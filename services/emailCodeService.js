import { prisma } from "../config/prisma.js";
import { badRequest } from "../errors/AppError.js";
import { CODE_TTL_MS, RESEND_PAUSE_MS, codeMatches, generateCode, hashCode } from "../utils/codes.js";
import { mailService } from "./mailService.js";
import { templates } from "./mailTemplates.js";

export const MAX_ATTEMPTS = 5;
// Один текст для всех случаев: по ответу нельзя узнать, есть ли такой адрес.
export const INVALID_CODE = "Неверный или просроченный код";

export function createEmailCodeService({ db, mailer, now = () => Date.now() }) {
  const where = (userId, purpose) => ({ userId_purpose: { userId, purpose } });
  const context = (userId, purpose) => `${purpose}:${userId}`;

  return {
    // Отправляет новый код. Чаще раза в минуту письмо не шлётся: возвращается false.
    async issue(user, purpose) {
      const existing = await db.emailCode.findUnique({ where: where(user.id, purpose) });
      if (existing && now() - existing.createdAt.getTime() < RESEND_PAUSE_MS) return false;

      const code = generateCode();
      const data = {
        codeHash: hashCode(code, context(user.id, purpose)),
        expiresAt: new Date(now() + CODE_TTL_MS),
        attempts: 0,
        createdAt: new Date(now())
      };

      await db.emailCode.upsert({
        where: where(user.id, purpose),
        create: { userId: user.id, purpose, ...data },
        update: data
      });

      return mailer.send({ to: user.email, ...templates[purpose](user, code) });
    },

    // Проверяет код и сразу удаляет его: повторно использовать нельзя.
    async consume(user, purpose, code) {
      const record = await db.emailCode.findUnique({ where: where(user.id, purpose) });
      if (!record || record.expiresAt.getTime() <= now()) throw badRequest(INVALID_CODE);

      // Попытка засчитывается атомарно до сравнения, чтобы параллельный подбор не обошёл лимит.
      const { count } = await db.emailCode.updateMany({
        where: { id: record.id, attempts: { lt: MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } }
      });
      if (count === 0) throw badRequest("Слишком много попыток. Запросите новый код");

      if (!codeMatches(code, context(user.id, purpose), record.codeHash)) {
        throw badRequest(INVALID_CODE);
      }

      const removed = await db.emailCode.deleteMany({
        where: { id: record.id, codeHash: record.codeHash }
      });
      if (removed.count === 0) throw badRequest(INVALID_CODE);
    }
  };
}

export const emailCodeService = createEmailCodeService({ db: prisma, mailer: mailService });
