import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { createOrderService } from "../../services/orderService.js";

describe("orderService", () => {
  let db;
  let mailer;
  let service;

  const student = { id: 2, role: "user" };

  beforeEach(() => {
    db = {
      course: { findMany: jest.fn() },
      enrollment: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
      payment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      order: {
        create: jest.fn(({ data }) => Promise.resolve({ id: 1, ...data })),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      }
    };
    // Транзакция выполняет переданную функцию с той же заглушкой базы.
    db.$transaction = jest.fn((work) => work(db));
    mailer = { send: jest.fn(), sendLater: jest.fn() };
    service = createOrderService({ db, mailer });
  });

  const courses = (...prices) => prices.map((price, i) => ({ id: i + 1, title: `Курс ${i + 1}`, price }));

  test("сумма складывается из цен в базе", async () => {
    db.course.findMany.mockResolvedValue(courses(1000, 2500));

    const order = await service.create(2, [1, 2]);

    expect(order).toMatchObject({ userId: 2, total: 3500, status: "new" });
    expect(order.enrollments.create).toEqual([
      { courseId: 1, userId: 2, price: 1000 },
      { courseId: 2, userId: 2, price: 2500 }
    ]);
  });

  test("нулевая сумма — заявка сразу оплачена", async () => {
    db.course.findMany.mockResolvedValue(courses(0));
    db.order.create.mockResolvedValue({ id: 1, total: 0, status: "paid", enrollments: [] });

    await expect(service.create(2, [1])).resolves.toMatchObject({ total: 0, status: "paid" });
  });

  test("недоступный курс — 400 с его номером", async () => {
    db.course.findMany.mockResolvedValue(courses(100));

    await expect(service.create(2, [1, 7])).rejects.toMatchObject({ status: 400, message: expect.stringContaining("7") });
    expect(db.order.create).not.toHaveBeenCalled();
  });

  test("действующая запись — 409", async () => {
    db.course.findMany.mockResolvedValue(courses(100));
    db.enrollment.findMany.mockResolvedValue([{ course: { title: "Курс 1" } }]);

    await expect(service.create(2, [1])).rejects.toMatchObject({ status: 409 });
  });

  test("нарушение уникального индекса превращается в 409", async () => {
    db.$transaction.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));

    await expect(service.create(2, [1])).rejects.toMatchObject({ status: 409 });
  });

  test("чужая заявка — 403, администратору доступна", async () => {
    db.order.findUnique.mockResolvedValue({ id: 1, userId: 3 });

    await expect(service.getById(1, student)).rejects.toMatchObject({ status: 403 });
    await expect(service.getById(1, { id: 1, role: "admin" })).resolves.toMatchObject({ id: 1 });
  });

  test("несуществующая заявка — 404", async () => {
    db.order.findUnique.mockResolvedValue(null);

    await expect(service.getById(1, student)).rejects.toMatchObject({ status: 404 });
  });

  test("студент не отменяет оплаченную заявку", async () => {
    db.order.findUnique.mockResolvedValue({ id: 1, userId: 2, status: "paid" });

    await expect(service.cancelOwn(1, student)).rejects.toMatchObject({ status: 409 });
    expect(db.order.updateMany).not.toHaveBeenCalled();
  });

  test("отмена освобождает записи на курсы", async () => {
    db.order.findUnique.mockResolvedValue({ id: 1, userId: 2, status: "new" });

    await service.cancelOwn(1, student);

    expect(db.enrollment.updateMany).toHaveBeenCalledWith({ where: { orderId: 1 }, data: { isActive: null } });
  });

  test("отмена оплаченной заявки помечает платежи возвращёнными и ставит письмо в очередь", async () => {
    db.order.findUnique.mockResolvedValue({ id: 1, userId: 2, status: "paid" });

    await service.setStatus(1, "cancelled");

    expect(db.payment.updateMany).toHaveBeenCalledWith({
      where: { orderId: 1, status: "succeeded" },
      data: { status: "refunded" }
    });
    expect(mailer.sendLater).toHaveBeenCalledTimes(1);
  });

  test("из cancelled вернуться нельзя", async () => {
    db.order.findUnique.mockResolvedValue({ id: 1, userId: 2, status: "cancelled" });

    await expect(service.setStatus(1, "paid")).rejects.toMatchObject({ status: 409 });
  });

  test("статус изменён параллельным запросом — 409", async () => {
    db.order.findUnique.mockResolvedValue({ id: 1, userId: 2, status: "new" });
    db.order.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.setStatus(1, "paid")).rejects.toMatchObject({ status: 409 });
  });
});
