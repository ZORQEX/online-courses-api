import { prisma } from "../config/prisma.js";
import { badRequest, conflict, forbidden, unauthorized } from "../errors/AppError.js";
import { publicUserSelect, toPublicUser } from "../utils/serialize.js";
import { INVALID_CODE, emailCodeService } from "./emailCodeService.js";
import { mailService } from "./mailService.js";
import * as passwords from "./passwordService.js";
import * as tokens from "./tokenService.js";

const EMAIL_TAKEN = "Пользователь с таким email уже зарегистрирован";
const BAD_CREDENTIALS = "Неверный email или пароль";

export function createAuthService({ db, passwordService, tokenService, codes, mailer }) {
  // Хеш несуществующего пароля: проверка занимает одинаковое время и для чужого email,
  // поэтому по скорости ответа нельзя узнать, зарегистрирован ли адрес.
  let dummyHash;

  const session = (user) => ({
    accessToken: tokenService.issueAccessToken(user),
    user: toPublicUser(user)
  });

  return {
    async register({ name, email, password }) {
      const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
      if (existing) throw conflict(EMAIL_TAKEN);

      const passwordHash = await passwordService.hashPassword(password);
      let user;

      try {
        // Роль задаёт только сервер: публичная регистрация всегда создаёт обычного пользователя.
        user = await db.user.create({
          data: { name, email, passwordHash, role: "user", emailVerified: false },
          select: publicUserSelect
        });
      } catch (error) {
        if (error.code === "P2002") throw conflict(EMAIL_TAKEN);
        throw error;
      }

      const emailSent = await codes.issue(user, "verify");
      return { ...user, emailSent };
    },

    async verifyEmail({ email, code }) {
      const user = await db.user.findUnique({ where: { email } });
      if (!user || user.emailVerified) throw badRequest(INVALID_CODE);

      await codes.consume(user, "verify", code);
      await db.user.update({ where: { id: user.id }, data: { emailVerified: true } });

      return session(user);
    },

    // Ответ всегда одинаковый, письмо уходит только настоящему неподтверждённому адресу.
    resendVerification({ email }) {
      mailer.sendLater(async () => {
        const user = await db.user.findUnique({ where: { email } });
        if (user && !user.emailVerified) await codes.issue(user, "verify");
      });
    },

    async login({ email, password }) {
      const user = await db.user.findUnique({ where: { email } });
      dummyHash ??= await passwordService.hashPassword("dummy-password");

      const matches = await passwordService.verifyPassword(user?.passwordHash ?? dummyHash, password);
      if (!user || !matches) throw unauthorized(BAD_CREDENTIALS);

      // Об этом узнаёт только тот, кто знает пароль.
      if (!user.emailVerified) {
        await codes.issue(user, "verify");
        throw forbidden("Подтвердите почту: мы отправили код в письме", "EMAIL_NOT_VERIFIED");
      }

      return session(user);
    },

    forgotPassword({ email }) {
      mailer.sendLater(async () => {
        const user = await db.user.findUnique({ where: { email } });
        if (user) await codes.issue(user, "reset");
      });
    },

    // Код из письма доказывает владение адресом, поэтому почта заодно считается подтверждённой.
    async resetPassword({ email, code, password }) {
      const user = await db.user.findUnique({ where: { email } });
      if (!user) throw badRequest(INVALID_CODE);

      await codes.consume(user, "reset", code);
      const passwordHash = await passwordService.hashPassword(password);
      await db.user.update({
        where: { id: user.id },
        data: { passwordHash, emailVerified: true }
      });
      await db.emailCode.deleteMany({ where: { userId: user.id } });

      return session(user);
    },

    // Пользователь читается из базы на каждом запросе: роль и сам факт существования
    // аккаунта всегда актуальны, даже если токен выдан раньше.
    async authenticate(token) {
      const id = tokenService.verifyAccessToken(token);
      const user = await db.user.findUnique({ where: { id }, select: publicUserSelect });
      if (!user) throw unauthorized("Пользователь токена не найден");
      return user;
    }
  };
}

export const authService = createAuthService({
  db: prisma,
  passwordService: passwords,
  tokenService: tokens,
  codes: emailCodeService,
  mailer: mailService
});
