import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import { api, bearer, prisma, seedBasics } from "../support/fixtures.js";

let data;

beforeEach(async () => {
  data = await seedBasics();
});

afterAll(() => prisma.$disconnect());

const order = (user, courseIds, extra = {}) =>
  api().post("/api/orders").set(bearer(user.token)).send({ courseIds, ...extra });

const setStatus = (user, id, status) =>
  api().patch(`/api/orders/${id}/status`).set(bearer(user.token)).send({ status });

describe("оформление заявки", () => {
  test("201: владелец и сумма определяются сервером", async () => {
    const response = await order(data.student, [data.paid.id], { userId: data.other.id, total: 0 }).expect(201);

    expect(response.body.data).toMatchObject({ userId: data.student.id, total: 20000, status: "new" });
    expect(response.body.data.enrollments[0]).toMatchObject({ price: 20000, course: { title: "Платный курс" } });
  });

  test("бесплатный курс сразу получает статус paid", async () => {
    const response = await order(data.student, [data.free.id]).expect(201);
    expect(response.body.data.status).toBe("paid");
  });

  test("401 без токена", async () => {
    await api().post("/api/orders").send({ courseIds: [data.paid.id] }).expect(401);
  });

  test.each([
    ["нет поля", undefined],
    ["пустой массив", []],
    ["строки", ["1"]],
    ["повторы", [1, 1]],
    ["несуществующий курс", [999999]]
  ])("400: %s", async (_name, courseIds) => {
    await order(data.student, courseIds).expect(400);
  });

  test("400: на черновик записаться нельзя, заявка не создаётся целиком", async () => {
    await order(data.student, [data.paid.id, data.draft.id]).expect(400);
    expect(await prisma.order.count()).toBe(0);
  });

  test("409: повторная запись на тот же курс", async () => {
    await order(data.student, [data.paid.id]).expect(201);
    await order(data.student, [data.free.id, data.paid.id]).expect(409);
    expect(await prisma.order.count()).toBe(1);
  });

  test("два одновременных запроса создают только одну заявку", async () => {
    const responses = await Promise.all([order(data.student, [data.paid.id]), order(data.student, [data.paid.id])]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.enrollment.count()).toBe(1);
  });
});

describe("доступ к заявкам", () => {
  test("студент видит только свои, чужую — 403, администратор — любую", async () => {
    const created = await order(data.student, [data.paid.id]).expect(201);
    const url = `/api/orders/${created.body.data.id}`;

    const own = await api().get("/api/orders/my").set(bearer(data.student.token)).expect(200);
    expect(own.body.data).toHaveLength(1);
    const foreign = await api().get("/api/orders/my").set(bearer(data.other.token)).expect(200);
    expect(foreign.body.data).toHaveLength(0);

    await api().get(url).set(bearer(data.student.token)).expect(200);
    await api().get(url).set(bearer(data.other.token)).expect(403);
    await api().get(url).set(bearer(data.admin.token)).expect(200);
    await api().get("/api/orders/999999").set(bearer(data.admin.token)).expect(404);
  });

  test("список всех заявок только для администратора, без хешей паролей", async () => {
    await order(data.student, [data.paid.id]).expect(201);
    await api().get("/api/orders").expect(401);
    await api().get("/api/orders").set(bearer(data.student.token)).expect(403);

    const response = await api().get("/api/orders?status=new").set(bearer(data.admin.token)).expect(200);
    expect(response.body.data[0].user.email).toBe("student@test.kz");
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
  });
});

describe("статусы заявки и доступ к урокам", () => {
  test("урок открывается только после подтверждения оплаты", async () => {
    const lesson = `/api/lessons/${data.lesson.id}`;
    await api().get(lesson).expect(401);
    await api().get(lesson).set(bearer(data.student.token)).expect(403);

    const created = await order(data.student, [data.paid.id]).expect(201);
    await api().get(lesson).set(bearer(data.student.token)).expect(403);

    await setStatus(data.student, created.body.data.id, "paid").expect(403);
    await setStatus(data.admin, created.body.data.id, "paid").expect(200);

    const opened = await api().get(lesson).set(bearer(data.student.token)).expect(200);
    expect(opened.body.data.content).toBe("Секретный текст урока");
    await api().get(lesson).set(bearer(data.other.token)).expect(403);
    await api().get(lesson).set(bearer(data.admin.token)).expect(200);

    await setStatus(data.admin, created.body.data.id, "cancelled").expect(200);
    await api().get(lesson).set(bearer(data.student.token)).expect(403);
  });

  test("409 на недопустимый переход, 400 на неизвестный статус", async () => {
    const created = await order(data.student, [data.paid.id]).expect(201);
    const { id } = created.body.data;

    await setStatus(data.admin, id, "new").expect(400);
    await setStatus(data.admin, id, ["paid"]).expect(400);
    await api().get("/api/orders?status=new&status=paid").set(bearer(data.admin.token)).expect(400);
    await setStatus(data.admin, id, "cancelled").expect(200);
    await setStatus(data.admin, id, "paid").expect(409);
  });

  test("отмена: только своя неоплаченная, после неё можно записаться снова", async () => {
    const created = await order(data.student, [data.paid.id]).expect(201);
    const cancel = `/api/orders/${created.body.data.id}/cancel`;

    await api().patch(cancel).set(bearer(data.other.token)).expect(403);
    const cancelled = await api().patch(cancel).set(bearer(data.student.token)).expect(200);
    expect(cancelled.body.data.status).toBe("cancelled");
    await api().patch(cancel).set(bearer(data.student.token)).expect(409);

    await order(data.student, [data.paid.id]).expect(201);
  });

  test("мои курсы и список студентов курса", async () => {
    await order(data.student, [data.free.id]).expect(201);

    const mine = await api().get("/api/enrollments/my").set(bearer(data.student.token)).expect(200);
    expect(mine.body.data[0].course.title).toBe("Бесплатный курс");

    const url = `/api/courses/${data.free.id}/students`;
    await api().get(url).set(bearer(data.student.token)).expect(403);
    const students = await api().get(url).set(bearer(data.admin.token)).expect(200);
    expect(students.body.data.enrollments[0].user.email).toBe("student@test.kz");
    expect(students.body.data.enrollments[0].user).not.toHaveProperty("passwordHash");
  });
});

describe("уроки", () => {
  const lesson = { title: "Второй урок", content: "Текст второго урока", position: 2, durationMinutes: 30 };

  test("200: гость видит программу без текстов", async () => {
    const response = await api().get(`/api/courses/${data.paid.id}/lessons`).expect(200);
    expect(response.body.data[0]).not.toHaveProperty("content");
    await api().get(`/api/courses/${data.draft.id}/lessons`).expect(404);
  });

  test("CRUD администратора: 201, 409, 200, 404, 403", async () => {
    const admin = bearer(data.admin.token);
    const url = `/api/courses/${data.paid.id}/lessons`;

    await api().post(url).set(bearer(data.student.token)).send(lesson).expect(403);
    const created = await api().post(url).set(admin).send(lesson).expect(201);
    await api().post(url).set(admin).send(lesson).expect(409);
    await api().post(url).set(admin).send({ ...lesson, position: "3" }).expect(400);
    await api().post("/api/courses/999999/lessons").set(admin).send(lesson).expect(404);

    const one = `/api/lessons/${created.body.data.id}`;
    await api().patch(one).set(admin).send({ title: "Новое название" }).expect(200);
    await api().patch(one).set(admin).send({ position: 1 }).expect(409);
    await api().delete(one).set(admin).expect(200);
    await api().delete(one).set(admin).expect(404);
  });
});
