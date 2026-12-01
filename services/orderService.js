import { prisma } from "../config/prisma.js";
import { badRequest, conflict, forbidden, notFound } from "../errors/AppError.js";
import { publicUserSelect } from "../utils/serialize.js";
import { mailService } from "./mailService.js";
import { templates } from "./mailTemplates.js";

const NOT_FOUND = "Заявка не найдена";
const ALREADY_ENROLLED = "Вы уже записаны на один из выбранных курсов";

// Из какого статуса в какой администратор может перевести заявку.
export const STATUS_TRANSITIONS = Object.freeze({
  new: ["paid", "cancelled"],
  paid: ["cancelled"],
  cancelled: []
});

const orderInclude = {
  enrollments: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      price: true,
      isActive: true,
      course: { select: { id: true, title: true, coverUrl: true } }
    }
  },
  // Состоявшиеся платежи: по ним клиент показывает ссылку на чек.
  payments: {
    where: { status: { in: ["succeeded", "refunded"] } },
    orderBy: { id: "desc" },
    select: { id: true, status: true, cardBrand: true, cardLast4: true, receiptNumber: true }
  }
};

const adminOrderInclude = {
  ...orderInclude,
  user: { select: publicUserSelect }
};

export function createOrderService({ db, mailer }) {
  const titles = (order) => order.enrollments.map((item) => item.course.title);

  // Уведомление не задерживает ответ и не отменяет операцию, если почта недоступна.
  function notify(userId, build) {
    mailer.sendLater(async () => {
      const user = await db.user.findUnique({ where: { id: userId }, select: publicUserSelect });
      if (user) await mailer.send({ to: user.email, ...build(user) });
    });
  }

  async function findOrFail(id, include = orderInclude) {
    const order = await db.order.findUnique({ where: { id }, include });
    if (!order) throw notFound(NOT_FOUND);
    return order;
  }

  // Меняет статус только если он не изменился с момента проверки (защита от двух одновременных запросов).
  async function changeStatus(order, status) {
    if (!STATUS_TRANSITIONS[order.status].includes(status)) {
      throw conflict(`Нельзя изменить статус заявки: ${order.status} → ${status}`);
    }

    let refunded = false;

    await db.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status }
      });
      if (count === 0) throw conflict("Статус заявки уже изменён, обновите данные");

      if (status === "cancelled") {
        await tx.enrollment.updateMany({ where: { orderId: order.id }, data: { isActive: null } });
        // Незавершённые попытки закрываются, прошедшая оплата помечается возвращённой.
        await tx.payment.updateMany({
          where: { orderId: order.id, status: "pending" },
          data: { status: "failed", failureReason: "Заявка отменена", codeHash: null }
        });
        const refund = await tx.payment.updateMany({
          where: { orderId: order.id, status: "succeeded" },
          data: { status: "refunded" }
        });
        refunded = refund.count > 0;
      }
    });

    if (status === "cancelled") {
      notify(order.userId, (user) => templates.orderCancelled({ user, order, refunded }));
    }
  }

  return {
    // userId приходит только из проверенного токена, цены — только из базы.
    async create(userId, courseIds) {
      let created;

      try {
        created = await db.$transaction(async (tx) => {
          const courses = await tx.course.findMany({
            where: { id: { in: courseIds }, isPublished: true },
            select: { id: true, title: true, price: true }
          });

          const found = new Set(courses.map((course) => course.id));
          const missing = courseIds.filter((id) => !found.has(id));
          if (missing.length > 0) {
            throw badRequest(`Курсы недоступны для записи: ${missing.join(", ")}`);
          }

          const taken = await tx.enrollment.findMany({
            where: { userId, courseId: { in: courseIds }, isActive: true },
            select: { course: { select: { title: true } } }
          });
          if (taken.length > 0) {
            const titles = taken.map((item) => `«${item.course.title}»`).join(", ");
            throw conflict(`Вы уже записаны: ${titles}`);
          }

          const total = courses.reduce((sum, course) => sum + course.price, 0);

          return tx.order.create({
            data: {
              userId,
              total,
              // Бесплатные курсы оплачивать не нужно — доступ открывается сразу.
              status: total === 0 ? "paid" : "new",
              enrollments: {
                create: courses.map((course) => ({
                  courseId: course.id,
                  userId,
                  price: course.price
                }))
              }
            },
            include: orderInclude
          });
        });
      } catch (error) {
        // Уникальный индекс сработает, даже если два одинаковых запроса пришли одновременно.
        if (error.code === "P2002") throw conflict(ALREADY_ENROLLED);
        throw error;
      }

      notify(userId, (user) =>
        templates.orderCreated({ user, order: created, titles: titles(created) })
      );
      return created;
    },

    listOwn(userId) {
      return db.order.findMany({
        where: { userId },
        orderBy: { id: "desc" },
        include: orderInclude
      });
    },

    listAll({ status } = {}) {
      return db.order.findMany({
        where: status ? { status } : {},
        orderBy: { id: "desc" },
        include: adminOrderInclude
      });
    },

    async getById(id, user) {
      const order = await findOrFail(id, user.role === "admin" ? adminOrderInclude : orderInclude);

      if (user.role !== "admin" && order.userId !== user.id) {
        throw forbidden("Это заявка другого пользователя");
      }

      return order;
    },

    async cancelOwn(id, user) {
      const order = await findOrFail(id);

      if (order.userId !== user.id) throw forbidden("Это заявка другого пользователя");
      if (order.status !== "new") {
        throw conflict("Самостоятельно можно отменить только неоплаченную заявку");
      }

      await changeStatus(order, "cancelled");
      return findOrFail(id);
    },

    async setStatus(id, status) {
      const order = await findOrFail(id);
      await changeStatus(order, status);
      return findOrFail(id, adminOrderInclude);
    }
  };
}

export const orderService = createOrderService({ db: prisma, mailer: mailService });
