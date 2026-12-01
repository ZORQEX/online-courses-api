import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { createAuthService } from "../../services/authService.js";

describe("authService", () => {
  let db;
  let passwordService;
  let tokenService;
  let service;

  const stored = { id: 5, name: "Алия", email: "a@test.kz", role: "user", passwordHash: "hash", createdAt: new Date() };

  beforeEach(() => {
    db = { user: { findUnique: jest.fn(), create: jest.fn() } };
    passwordService = { hashPassword: jest.fn().mockResolvedValue("hash"), verifyPassword: jest.fn() };
    tokenService = { issueAccessToken: jest.fn().mockReturnValue("token"), verifyAccessToken: jest.fn() };
    service = createAuthService({ db, passwordService, tokenService });
  });

  test("register сохраняет хеш и всегда назначает роль user", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: 5 });

    await service.register({ name: "Алия", email: "a@test.kz", password: "secret123", role: "admin" });

    const { data, select } = db.user.create.mock.calls[0][0];
    expect(data).toEqual({ name: "Алия", email: "a@test.kz", passwordHash: "hash", role: "user" });
    expect(select).not.toHaveProperty("passwordHash");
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
  });

  test("login возвращает токен и пользователя без passwordHash", async () => {
    db.user.findUnique.mockResolvedValue(stored);
    passwordService.verifyPassword.mockResolvedValue(true);

    const result = await service.login({ email: "a@test.kz", password: "secret123" });

    expect(result.accessToken).toBe("token");
    expect(result.user).toMatchObject({ id: 5, role: "user" });
    expect(result.user).not.toHaveProperty("passwordHash");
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

  test("authenticate: пользователя из токена нет — 401", async () => {
    tokenService.verifyAccessToken.mockReturnValue(9);
    db.user.findUnique.mockResolvedValue(null);

    await expect(service.authenticate("t")).rejects.toMatchObject({ status: 401 });
  });
});
