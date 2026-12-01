import { prisma } from "../config/prisma.js";
import {
  AppError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  paymentDeclined
} from "../errors/AppError.js";
import {
  CODE_TTL_MS,
  RESEND_PAUSE_MS,
  codeMatches,
  generateCode,
  hashCode,
  maskEmail
} from "../utils/codes.js";
import * as bankSimulator from "./bankSimulator.js";
import { mailService } from "./mailService.js";
import { templates } from "./mailTemplates.js";

export const MAX_CONFIRM_ATTEMPTS = 3;
const ONLY_TEST_CARDS = "Это учебная оплата: принимаются только тестовые карты из списка";

// Хеш кода и служебные счётчики наружу не отдаются.
const publicSelect = {
  id: true,
  orderId: true,
  amount: true,
  status: true,
  cardBrand: true,
  cardLast4: true,
  failureReason: true,
  receiptNumber: true,
  createdAt: true,
  paidAt: true
};

const withOwner = {
  order: {
    select: {
      id: true,
      userId: true,
      status: true,
      user: { select: { id: true, name: true, email: true } },
      enrollments: { select: { price: true, course: { select: { id: true, title: true } } } }
    }
  }
};

export function createPaymentService({ db, bank, mailer, now = () => Date.now() }) {
  const context = (orderId) => `payment:${orderId}`;
  const titles = (order) => order.enrollments.map((item) => item.course.title);

  async function findOrFail(id) {
    const payment = await db.payment.findUnique({
      where: { id },
      select: { ...publicSelect, codeHash: true, codeExpiresAt: true, attempts: true, ...withOwner }
    });
    if (!payment) throw notFound("Платёж не найден");
    return payment;
  }

  function present({ codeHash, codeExpiresAt, attempts, order, ...payment }) {
    const { user, enrollments, userId, ...rest } = order;
    return {
      ...payment,
      order: { ...rest, items: enrollments.map(({ price, course }) => ({ ...course, price })) },
      payer: { name: user.name, email: user.email }
    };
  }

  const fail = (id, reason) =>
    db.payment.updateMany({
      where: { id, status: "pending" },
      data: { status: "failed", failureReason: reason, codeHash: null }
    });

  async function sendCode(payment, user, code) {
    return mailer.send({
      to: user.email,
      ...templates.paymentCode({ user, amount: payment.amount, last4: payment.cardLast4, code })
    });
  }

  // Платёж, который ещё ждёт кода и принадлежит этому пользователю.
  async function findPending(id, user) {
    const payment = await findOrFail(id);
    if (payment.order.userId !== user.id) throw forbidden("Это платёж другого пользователя");
    if (payment.status !== "pending") throw conflict("Этот платёж уже завершён");
    return payment;
  }

  return {
    // Шаг 1: «банк» проверяет карту и отправляет код подтверждения на почту (аналог 3-D Secure).
    async create(orderId, user, { cardNumber }) {
      const order = await db.order.findUnique({ where: { id: orderId } });
      if (!order) throw notFound("Заявка не найдена");
      if (order.userId !== user.id) throw forbidden("Это заявка другого пользователя");
      if (order.status !== "new") throw conflict("Заявка уже оплачена или отменена");

      const card = bank.findTestCard(cardNumber);
      if (!card) {
        throw badRequest(ONLY_TEST_CARDS, [{ field: "cardNumber", message: ONLY_TEST_CARDS }]);
      }

      // Одновременно действует только одна попытка.
      await db.payment.updateMany({
        where: { orderId, status: "pending" },
        data: { status: "failed", failureReason: "Начата новая попытка", codeHash: null }
      });

      // Из номера карты сохраняются только платёжная система и четыре последние цифры.
      const base = {
        orderId,
        amount: order.total,
        cardBrand: card.brand,
        cardLast4: cardNumber.slice(-4)
      };

      if (card.decline) {
        await db.payment.create({ data: { ...base, status: "failed", failureReason: card.decline } });
        throw paymentDeclined(card.decline);
      }

      const code = generateCode();
      const payment = await db.payment.create({
        data: {
          ...base,
          codeHash: hashCode(code, context(orderId)),
          codeExpiresAt: new Date(now() + CODE_TTL_MS)
        },
        select: publicSelect
      });

      const emailSent = await sendCode(payment, user, code);

      return { ...payment, emailSent, sentTo: maskEmail(user.email) };
    },

    async resendCode(id, user) {
      const payment = await findPending(id, user);
      const sentAt = payment.codeExpiresAt.getTime() - CODE_TTL_MS;

      if (now() - sentAt < RESEND_PAUSE_MS) {
        throw new AppError(429, "Новый код можно запросить через минуту после предыдущего");
      }

      const code = generateCode();
      await db.payment.update({
        where: { id },
        data: {
          codeHash: hashCode(code, context(payment.orderId)),
          codeExpiresAt: new Date(now() + CODE_TTL_MS)
        }
      });

      const emailSent = await sendCode(payment, user, code);
      return { id, emailSent, sentTo: maskEmail(user.email) };
    },

    // Шаг 2: код из письма. Только после него деньги «списываются», а курсы открываются.
    async confirm(id, user, code) {
      const payment = await findPending(id, user);

      if (payment.codeExpiresAt.getTime() <= now()) {
        await fail(id, "Истекло время подтверждения");
        throw paymentDeclined("Истекло время подтверждения. Начните оплату заново");
      }

      const { count } = await db.payment.updateMany({
        where: { id, status: "pending", attempts: { lt: MAX_CONFIRM_ATTEMPTS } },
        data: { attempts: { increment: 1 } }
      });
      if (count === 0) {
        // Пока шла проверка, параллельный запрос мог уже завершить этот платёж.
        const current = await db.payment.findUnique({ where: { id }, select: { status: true } });
        if (current.status !== "pending") throw conflict("Этот платёж уже завершён");
        throw paymentDeclined("Попытки закончились. Начните оплату заново");
      }

      if (!codeMatches(code, context(payment.orderId), payment.codeHash)) {
        const left = MAX_CONFIRM_ATTEMPTS - payment.attempts - 1;
        if (left <= 0) {
          await fail(id, "Три неверных кода");
          throw paymentDeclined("Операция отклонена: три неверных кода");
        }
        throw badRequest(`Неверный код. Осталось попыток: ${left}`);
      }

      await db.$transaction(async (tx) => {
        // Заявка оплачивается один раз, даже если запросы пришли одновременно.
        const order = await tx.order.updateMany({
          where: { id: payment.orderId, status: "new" },
          data: { status: "paid" }
        });
        if (order.count === 0) throw conflict("Заявка уже оплачена или отменена");

        const paidAt = new Date(now());
        const day = paidAt.toISOString().slice(0, 10).replaceAll("-", "");

        const updated = await tx.payment.updateMany({
          where: { id, status: "pending" },
          data: {
            status: "succeeded",
            paidAt,
            codeHash: null,
            receiptNumber: `KS-${day}-${String(id).padStart(5, "0")}`
          }
        });
        if (updated.count === 0) throw conflict("Этот платёж уже завершён");
      });

      const done = await findOrFail(id);
      await mailer.send({
        to: done.order.user.email,
        ...templates.receipt({ user: done.order.user, payment: done, titles: titles(done.order) })
      });

      return present(done);
    },

    // Чек виден владельцу и администратору.
    async getById(id, user) {
      const payment = await findOrFail(id);
      if (user.role !== "admin" && payment.order.userId !== user.id) {
        throw forbidden("Это платёж другого пользователя");
      }
      return present(payment);
    }
  };
}

export const paymentService = createPaymentService({
  db: prisma,
  bank: bankSimulator,
  mailer: mailService
});
