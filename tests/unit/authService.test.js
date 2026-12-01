import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { createAuthService } from "../../services/authService.js";

describe("authService", () => {
  let db;
  let passwordService;
  let tokenService;
  let codes;
  let mailer;
  let service;

  const stored = {
    id: 5,
    name: "Алия",
    email: "a@test.kz",
    role: "user",
    passwordHash: "hash",
    emailVerified: true,
    createdAt: new Date()
  };

  beforeEach(() => {
    db = {
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      emailCode: { deleteMany: jest.fn() }
    };
    passwordService = { hashPassword: jest.fn().mockResolvedValue("hash"), verifyPassword: jest.fn() };
    tokenService = { issueAccessToken: jest.fn().mockReturnValue("token"), verifyAccessToken: jest.fn() };
    codes = { issue: jest.fn().mockResolvedValue(true), consume: jest.fn() };
    mailer = { sendLater: jest.fn((task) => task()) };
    service = createAuthService({ db, passwordService, tokenService, codes, mailer });
  });

  test("register сохраняет хеш, роль user и неподтверждённую почту, отправляет код", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: 5 });

    const result = await service.register({
      name: "Алия",
      email: "a@test.kz",
      password: "secret123",
      role: "admin"
    });

    const { data, select } = db.user.create.mock.calls[0][0];
    expect(data).toEqual({
      name: "Алия",
      email: "a@test.kz",
      passwordHash: "hash",
      role: "user",
      emailVerified: false
    });
    expect(select).not.toHaveProperty("passwordHash");
    expect(codes.issue).toHaveBeenCalledWith({ id: 5 }, "verify");
    expect(result.emailSent).toBe(true);
  });

  test("register: занятый email даёт 409 без хеширования", async () => {
    db.user.findUnique.mockResolvedValue({ id: 1 });

    await expect(service.register({ email: "a@test.kz" })).rejects.toMatchObject({ status: 409 });
    expect(passwordService.hashPassword).not.toHaveBeenCalled();
  });

  test("register: гонка двух регистраций тоже даёт 409", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));

    await expect(service.register({ email: "a@test.kz" })).rejects.toMatchObject({ status: 409 });
    expect(codes.issue).not.toHaveBeenCalled();
  });

  test("login возвращает токен и пользователя без passwordHash", async () => {
    db.user.findUnique.mockResolvedValue(stored);
    passwordService.verifyPassword.mockResolvedValue(true);

    const result = await service.login({ email: "a@test.kz", password: "secret123" });

    expect(result.accessToken).toBe("token");
    expect(result.user).toMatchObject({ id: 5, role: "user" });
    expect(result.user).not.toHaveProperty("passwordHash");
  });

  test("login: неподтверждённая почта — 403 и новый код вместо токена", async () => {
    db.user.findUnique.mockResolvedValue({ ...stored, emailVerified: false });
    passwordService.verifyPassword.mockResolvedValue(true);

    await expect(service.login({ email: "a@test.kz", password: "x" })).rejects.toMatchObject({
      status: 403,
      code: "EMAIL_NOT_VERIFIED"
    });
    expect(codes.issue).toHaveBeenCalled();
    expect(tokenService.issueAccessToken).not.toHaveBeenCalled();
  });

  test("login: неверный пароль — 401", async () => {
    db.user.findUnique.mockResolvedValue(stored);
    passwordService.verifyPassword.mockResolvedValue(false);

    await expect(service.login({ email: "a@test.kz", password: "x" })).rejects.toMatchObject({ status: 401 });
    expect(tokenService.issueAccessToken).not.toHaveBeenCalled();
  });

  test("login: неизвестный email — 401, но пароль всё равно проверяется", async () => {
    db.user.findUnique.mockResolvedValue(null);
    passwordService.verifyPassword.mockResolvedValue(true);

    await expect(service.login({ email: "no@test.kz", password: "x" })).rejects.toMatchObject({ status: 401 });
    expect(passwordService.verifyPassword).toHaveBeenCalledTimes(1);
  });

  test("forgotPassword не шлёт код неизвестному адресу", async () => {
    db.user.findUnique.mockResolvedValue(null);

    await service.forgotPassword({ email: "no@test.kz" });

    expect(codes.issue).not.toHaveBeenCalled();
  });

  test("resetPassword без верного кода не меняет пароль", async () => {
    db.user.findUnique.mockResolvedValue(stored);
    codes.consume.mockRejectedValue(Object.assign(new Error("bad"), { status: 400 }));

    await expect(service.resetPassword({ email: "a@test.kz", code: "000000" })).rejects.toThrow("bad");
    expect(db.user.update).not.toHaveBeenCalled();
  });

  test("authenticate: пользователя из токена нет — 401", async () => {
    tokenService.verifyAccessToken.mockReturnValue(9);
    db.user.findUnique.mockResolvedValue(null);

    await expect(service.authenticate("t")).rejects.toMatchObject({ status: 401 });
  });
});
