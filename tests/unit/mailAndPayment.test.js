import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { passesLuhn, TEST_CARDS, findTestCard } from "../../services/bankSimulator.js";
import { createEmailCodeService } from "../../services/emailCodeService.js";
import { createMailService } from "../../services/mailService.js";
import { templates } from "../../services/mailTemplates.js";
import { createPaymentService } from "../../services/paymentService.js";
import { createProgressService, toProgress } from "../../services/progressService.js";
import { codeMatches, generateCode, hashCode, maskEmail } from "../../utils/codes.js";
import { isFutureExpiry } from "../../validators/paymentValidators.js";

describe("коды подтверждения", () => {
  test("шесть цифр, совпадение только с тем же контекстом", () => {
    const code = generateCode();
    const hash = hashCode(code, "verify:1");

    expect(code).toMatch(/^\d{6}$/);
    expect(codeMatches(code, "verify:1", hash)).toBe(true);
    expect(codeMatches(code, "reset:1", hash)).toBe(false);
    expect(codeMatches(code, "verify:1", null)).toBe(false);
  });

  test("email маскируется", () => {
    expect(maskEmail("student@mail.kz")).toBe("s***t@mail.kz");
    expect(maskEmail("a@mail.kz")).toBe("a***@mail.kz");
  });

  test("повторный код раньше минуты не отправляется", async () => {
    const db = { emailCode: { findUnique: jest.fn().mockResolvedValue({ createdAt: new Date(1000) }), upsert: jest.fn() } };
    const mailer = { send: jest.fn() };
    const service = createEmailCodeService({ db, mailer, now: () => 30_000 });

    await expect(service.issue({ id: 1, email: "a@a.kz", name: "А" }, "verify")).resolves.toBe(false);
    expect(mailer.send).not.toHaveBeenCalled();
  });
});

describe("письма", () => {
  test("имя пользователя экранируется в HTML", () => {
    const message = templates.verify({ name: '<img src=x onerror="alert(1)">' }, "123456");

    expect(message.html).not.toContain("<img");
    expect(message.text).toContain("Код: 123456");
  });

  test("сбой почты не бросает исключение, а возвращает false", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const service = createMailService({ transport: jest.fn().mockRejectedValue(new Error("нет сети")), from: "x" });

    await expect(service.send({ to: "a@a.kz", subject: "s" })).resolves.toBe(false);
  });
});

describe("тестовый банк", () => {
  test("все тестовые номера проходят проверку Луна, опечатка — нет", () => {
    for (const card of TEST_CARDS) expect(passesLuhn(card.number)).toBe(true);
    expect(passesLuhn("4242424242424241")).toBe(false);
    expect(findTestCard("4111111111111111")).toBeNull();
  });

  test("срок действия: до конца месяца включительно", () => {
    const now = new Date(2026, 11, 15);

    expect(isFutureExpiry("12/26", now)).toBe(true);
    expect(isFutureExpiry("11/26", now)).toBe(false);
    expect(isFutureExpiry("1/27", now)).toBe(false);
  });
});

describe("paymentService", () => {
  let db;
  let mailer;
  let service;

  beforeEach(() => {
    db = {
      order: { findUnique: jest.fn().mockResolvedValue({ id: 7, userId: 2, status: "new", total: 500 }) },
      payment: { create: jest.fn(({ data }) => Promise.resolve({ id: 1, ...data })), updateMany: jest.fn() }
    };
    mailer = { send: jest.fn().mockResolvedValue(true) };
    service = createPaymentService({ db, bank: { findTestCard }, mailer });
  });

  const user = { id: 2, email: "s@test.kz", name: "С" };

  test("сумма берётся из заявки, сохраняются только 4 цифры", async () => {
    await service.create(7, user, { cardNumber: "4242424242424242" });

    const { data } = db.payment.create.mock.calls[0][0];
    expect(data).toMatchObject({ amount: 500, cardLast4: "4242" });
    expect(JSON.stringify(data)).not.toContain("4242424242424242");
    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  test("отказ банка: код не отправляется", async () => {
    await expect(service.create(7, user, { cardNumber: "4000000000000002" })).rejects.toMatchObject({ status: 402 });
    expect(mailer.send).not.toHaveBeenCalled();
  });

  test("чужую заявку оплатить нельзя", async () => {
    await expect(service.create(7, { id: 3 }, { cardNumber: "4242424242424242" })).rejects.toMatchObject({ status: 403 });
  });
});

describe("progressService", () => {
  test("проценты округляются, пустой курс — 0", () => {
    expect(toProgress(1, 3)).toEqual({ completed: 1, total: 3, percent: 33 });
    expect(toProgress(0, 0).percent).toBe(0);
  });

  test("пока уроки не пройдены, сертификата нет", async () => {
    const db = {
      lessonProgress: { upsert: jest.fn(), count: jest.fn().mockResolvedValue(1) },
      lesson: { count: jest.fn().mockResolvedValue(3) },
      enrollment: { findFirst: jest.fn() }
    };

    const result = await createProgressService({ db, mailer: {} }).complete({ id: 2 }, { id: 1, courseId: 4 });

    expect(result.certificateCode).toBeNull();
    expect(db.enrollment.findFirst).not.toHaveBeenCalled();
  });
});
