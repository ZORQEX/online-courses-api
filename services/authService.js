import { prisma } from "../config/prisma.js";
import { conflict, unauthorized } from "../errors/AppError.js";
import { publicUserSelect, toPublicUser } from "../utils/serialize.js";
import * as passwords from "./passwordService.js";
import * as tokens from "./tokenService.js";

const EMAIL_TAKEN = "Пользователь с таким email уже зарегистрирован";
const BAD_CREDENTIALS = "Неверный email или пароль";

export function createAuthService({ db, passwordService, tokenService }) {
  // Хеш несуществующего пароля: проверка занимает одинаковое время и для чужого email,
  // поэтому по скорости ответа нельзя узнать, зарегистрирован ли адрес.
  let dummyHash;

  return {
    async register({ name, email, password }) {
      const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
      if (existing) throw conflict(EMAIL_TAKEN);

      const passwordHash = await passwordService.hashPassword(password);

      try {
        // Роль задаёт только сервер: публичная регистрация всегда создаёт обычного пользователя.
        return await db.user.create({
          data: { name, email, passwordHash, role: "user" },
          select: publicUserSelect
        });
      } catch (error) {
        if (error.code === "P2002") throw conflict(EMAIL_TAKEN);
        throw error;
      }
    },

    async login({ email, password }) {
      const user = await db.user.findUnique({ where: { email } });
      dummyHash ??= await passwordService.hashPassword("dummy-password");

      const matches = await passwordService.verifyPassword(user?.passwordHash ?? dummyHash, password);
      if (!user || !matches) throw unauthorized(BAD_CREDENTIALS);

      return {
        accessToken: tokenService.issueAccessToken(user),
        user: toPublicUser(user)
      };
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
  tokenService: tokens
});
