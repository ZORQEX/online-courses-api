import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import jwt from "jsonwebtoken";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "../../config/env.js";
import { errorHandler } from "../../middleware/errorHandler.js";
import { createImageService, detectImageExtension } from "../../services/imageService.js";
import { hashPassword, verifyPassword } from "../../services/passwordService.js";
import { issueAccessToken, verifyAccessToken } from "../../services/tokenService.js";
import { pick } from "../../utils/pick.js";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

describe("passwordService", () => {
  test("Argon2id с солью: одинаковые пароли дают разные хеши", async () => {
    const [first, second] = await Promise.all([hashPassword("secret123"), hashPassword("secret123")]);

    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
    await expect(verifyPassword(first, "secret123")).resolves.toBe(true);
    await expect(verifyPassword(first, "secret124")).resolves.toBe(false);
  });
});

describe("tokenService", () => {
  test("выданный токен проходит проверку", () => {
    expect(verifyAccessToken(issueAccessToken({ id: 7, role: "user" }))).toBe(7);
  });

  const options = { subject: "7", issuer: env.jwtIssuer, audience: env.jwtAudience };

  test.each([
    ["просроченный", () => jwt.sign({}, env.jwtSecret, { ...options, expiresIn: -10 })],
    ["чужой секрет", () => jwt.sign({}, "y".repeat(40), options)],
    ["другой получатель", () => jwt.sign({}, env.jwtSecret, { ...options, audience: "other" })],
    ["без подписи (alg none)", () => jwt.sign({}, null, { ...options, algorithm: "none" })],
    ["другой алгоритм", () => jwt.sign({}, env.jwtSecret, { ...options, algorithm: "HS512" })]
  ])("401: %s", (_name, make) => {
    expect(() => verifyAccessToken(make())).toThrow(expect.objectContaining({ status: 401 }));
  });
});

describe("imageService", () => {
  let directory;
  let service;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "covers-"));
    service = createImageService({ directory });
  });

  afterEach(() => rm(directory, { recursive: true, force: true }));

  test("определяет тип по содержимому", () => {
    expect(detectImageExtension(png)).toBe("png");
    expect(detectImageExtension(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
    expect(detectImageExtension(Buffer.from("RIFF0000WEBPVP8 "))).toBe("webp");
    expect(detectImageExtension(Buffer.from("<?php echo 1;"))).toBeNull();
  });

  test("сохраняет под случайным именем и удаляет", async () => {
    const url = await service.saveCover(png);
    expect(await readdir(directory)).toHaveLength(1);

    await service.removeCover(url);
    expect(await readdir(directory)).toHaveLength(0);
  });

  test("не сохраняет посторонние файлы", async () => {
    await expect(service.saveCover(Buffer.from("text"))).rejects.toMatchObject({ status: 400 });
    expect(await readdir(directory)).toHaveLength(0);
  });

  test("не выходит за пределы своей папки и не трогает картинки сайта", async () => {
    await writeFile(join(directory, "keep.png"), png);

    await service.removeCover("/images/covers/keep.png");
    await service.removeCover("/uploads/covers/../../keep.png.missing");

    expect(await readdir(directory)).toEqual(["keep.png"]);
  });
});

describe("pick", () => {
  test("отбрасывает лишние и отсутствующие поля", () => {
    expect(pick({ title: "a", role: "admin", price: 0 }, ["title", "price", "level"])).toEqual({ title: "a", price: 0 });
  });
});

describe("errorHandler", () => {
  test("500 не раскрывает подробности ошибки", () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const res = { headersSent: false, set: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };

    errorHandler(new Error("password=secret at db.js:1"), { method: "GET", originalUrl: "/api" }, res, () => {});

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: { status: 500, message: "Внутренняя ошибка сервера" } });
    expect(console.error).toHaveBeenCalled();
  });
});
