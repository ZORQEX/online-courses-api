import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import { api, bearer, lastCode, mailsTo, prisma, seedBasics } from "../support/fixtures.js";

let data;
let orderId;

const CARD = { cardNumber: "4242 4242 4242 4242", expiry: "12/39", cvc: "123", holder: "Test Student" };

const createOrder = async (courseIds, user = data.student) =>
  (await api().post("/api/orders").set(bearer(user.token)).send({ courseIds }).expect(201)).body.data.id;
const pay = (change = {}, user = data.student, id = orderId) =>
  api().post(`/api/orders/${id}/payments`).set(bearer(user.token)).send({ ...CARD, ...change });
const confirm = (paymentId, code, user = data.student) =>
  api().post(`/api/payments/${paymentId}/confirm`).set(bearer(user.token)).send({ code });
const code = () => lastCode("student@test.kz");
const wrong = (value) => (value === "000000" ? "111111" : "000000");

beforeEach(async () => {
  data = await seedBasics();
  orderId = await createOrder([data.paid.id]);
});

afterAll(() => prisma.$disconnect());

describe("оплата картой", () => {
  test("201: платёж ждёт кода из письма, заявка ещё не оплачена", async () => {
    const response = await pay().expect(201);

    expect(response.body.data).toMatchObject({
      status: "pending",
      amount: 20000,
      cardBrand: "Visa",
      cardLast4: "4242",
      sentTo: "s***t@test.kz"
    });
    expect(response.body.data).not.toHaveProperty("codeHash");
    expect(await code()).toMatch(/^\d{6}$/);
    expect((await prisma.order.findUnique({ where: { id: orderId } })).status).toBe("new");
  });

  test("номер карты и CVC не сохраняются в базе и не возвращаются", async () => {
    const response = await pay().expect(201);
    const stored = JSON.stringify(await prisma.payment.findMany());

    for (const secret of ["4242424242424242", '"123"']) {
      expect(stored).not.toContain(secret);
      expect(JSON.stringify(response.body)).not.toContain(secret);
    }
  });

  test("200: верный код оплачивает заявку, открывает уроки и присылает чек", async () => {
    const created = await pay().expect(201);
    const response = await confirm(created.body.data.id, await code()).expect(200);

    expect(response.body.data).toMatchObject({ status: "succeeded", order: { status: "paid" } });
    expect(response.body.data.receiptNumber).toMatch(/^KS-\d{8}-\d{5}$/);
    await api().get(`/api/lessons/${data.lesson.id}`).set(bearer(data.student.token)).expect(200);

    const mails = await mailsTo("student@test.kz");
    expect(mails.at(-1).subject).toContain(response.body.data.receiptNumber);
  });

  test("409: повторное подтверждение и оплата уже оплаченной заявки", async () => {
    const created = await pay().expect(201);
    const value = await code();

    await confirm(created.body.data.id, value).expect(200);
    await confirm(created.body.data.id, value).expect(409);
    await pay().expect(409);
  });

  test("два одновременных подтверждения: оплата проходит один раз", async () => {
    const created = await pay().expect(201);
    const value = await code();
    const responses = await Promise.all([
      confirm(created.body.data.id, value),
      confirm(created.body.data.id, value)
    ]);

    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.payment.count({ where: { status: "succeeded" } })).toBe(1);
  });

  test.each([
    ["4000000000000002", "Банк отклонил операцию"],
    ["4000000000009995", "На карте недостаточно средств"]
  ])("402: тестовая карта %s отклоняется", async (cardNumber, message) => {
    const response = await pay({ cardNumber }).expect(402);

    expect(response.body.error).toMatchObject({ code: "PAYMENT_DECLINED", message });
    expect(await prisma.payment.findFirst()).toMatchObject({ status: "failed", failureReason: message });
  });

  test("400: настоящая (не тестовая) карта не принимается и не записывается", async () => {
    const response = await pay({ cardNumber: "4111111111111111" }).expect(400);

    expect(response.body.error.details[0].field).toBe("cardNumber");
    expect(await prisma.payment.count()).toBe(0);
  });

  test.each([
    ["короткий номер", { cardNumber: "4242" }],
    ["буквы в номере", { cardNumber: "4242abcd42424242" }],
    ["прошедший срок", { expiry: "01/20" }],
    ["месяц 13", { expiry: "13/30" }],
    ["CVC из двух цифр", { cvc: "12" }],
    ["цифры в имени", { holder: "123" }]
  ])("400: %s", async (_name, change) => {
    await pay(change).expect(400);
  });

  test("400 неверный код, после третьего — 402 и платёж отклонён", async () => {
    const created = await pay().expect(201);
    const value = await code();
    const { id } = created.body.data;

    const first = await confirm(id, wrong(value)).expect(400);
    expect(first.body.error.message).toContain("Осталось попыток: 2");
    await confirm(id, wrong(value)).expect(400);
    await confirm(id, wrong(value)).expect(402);
    await confirm(id, value).expect(409);
  });

  test("402: код просрочен", async () => {
    const created = await pay().expect(201);
    const value = await code();
    await prisma.payment.updateMany({ data: { codeExpiresAt: new Date(Date.now() - 1000) } });

    await confirm(created.body.data.id, value).expect(402);
  });

  test("новая попытка отменяет предыдущую", async () => {
    const first = await pay().expect(201);
    const oldCode = await code();
    await pay().expect(201);

    await confirm(first.body.data.id, oldCode).expect(409);
  });

  test("повторная отправка кода: 429 раньше минуты, затем 200", async () => {
    const created = await pay().expect(201);
    const resend = () =>
      api().post(`/api/payments/${created.body.data.id}/resend`).set(bearer(data.student.token));

    await resend().expect(429);
    await prisma.payment.updateMany({ data: { codeExpiresAt: new Date(Date.now() + 8 * 60 * 1000) } });
    await resend().expect(200);

    await confirm(created.body.data.id, await code()).expect(200);
  });

  test("401, 403, 404: чужие платежи и заявки", async () => {
    await api().post(`/api/orders/${orderId}/payments`).send(CARD).expect(401);
    await pay({}, data.other).expect(403);
    await pay({}, data.student, 999999).expect(404);

    const created = await pay().expect(201);
    const url = `/api/payments/${created.body.data.id}`;
    await confirm(created.body.data.id, await code(), data.other).expect(403);
    await api().get(url).set(bearer(data.other.token)).expect(403);
    await api().get(url).set(bearer(data.student.token)).expect(200);
    await api().get(url).set(bearer(data.admin.token)).expect(200);
    await api().get(url).expect(401);
    await api().get("/api/payments/999999").set(bearer(data.admin.token)).expect(404);
  });

  test("отмена оплаченной заявки помечает платёж возвращённым и пишет письмо", async () => {
    const created = await pay().expect(201);
    await confirm(created.body.data.id, await code()).expect(200);

    await api()
      .patch(`/api/orders/${orderId}/status`)
      .set(bearer(data.admin.token))
      .send({ status: "cancelled" })
      .expect(200);

    expect((await prisma.payment.findFirst()).status).toBe("refunded");
    expect((await mailsTo("student@test.kz")).at(-1).text).toContain("возвращённый");
  });

  test("GET /api/config перечисляет тестовые карты и не раскрывает секреты", async () => {
    const response = await api().get("/api/config").expect(200);

    expect(response.body.data.payments.testCards).toHaveLength(4);
    expect(JSON.stringify(response.body)).not.toMatch(/secret|smtp|password/i);
  });
});
