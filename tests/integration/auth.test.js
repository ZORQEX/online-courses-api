import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import jwt from "jsonwebtoken";
import { PASSWORD, api, bearer, prisma, seedBasics } from "../support/fixtures.js";

let data;

beforeEach(async () => {
  data = await seedBasics();
});

afterAll(() => prisma.$disconnect());

const newUser = { name: "Новый Студент", email: "new@test.kz", password: PASSWORD };

describe("POST /api/auth/register", () => {
  test("201: создаёт пользователя и не возвращает хеш пароля", async () => {
    const response = await api().post("/api/auth/register").send(newUser).expect(201);

    expect(response.body.data).toMatchObject({ email: "new@test.kz", role: "user" });
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|argon2/);
  });

  test("в базе хранится хеш Argon2id, а не пароль", async () => {
    await api().post("/api/auth/register").send(newUser).expect(201);
    const stored = await prisma.user.findUnique({ where: { email: "new@test.kz" } });

    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored.passwordHash).not.toContain(PASSWORD);
  });

  test("роль admin из запроса игнорируется", async () => {
    const response = await api()
      .post("/api/auth/register")
      .send({ ...newUser, role: "admin", id: 1 })
      .expect(201);

    expect(response.body.data.role).toBe("user");
    expect(response.body.data.id).not.toBe(1);
  });

  test("409: email уже занят, регистр букв не важен", async () => {
    await api()
      .post("/api/auth/register")
      .send({ ...newUser, email: "STUDENT@test.kz" })
      .expect(409);
  });

  test("400: перечисляет все неверные поля", async () => {
    const response = await api()
      .post("/api/auth/register")
      .send({ name: "A", email: "не-email", password: "короткий" })
      .expect(400);

    expect(response.body.error.details.map((item) => item.field)).toEqual(["name", "email", "password"]);
  });

  test("400: тело не в формате JSON", async () => {
    await api().post("/api/auth/register").type("form").send(newUser).expect(400);
  });

  test("400: синтаксически неверный JSON", async () => {
    const response = await api()
      .post("/api/auth/register")
      .set("Content-Type", "application/json")
      .send("{oops")
      .expect(400);

    expect(response.body.error.message).toBe("Некорректный JSON");
  });

  test("413: слишком большое тело запроса", async () => {
    await api()
      .post("/api/auth/register")
      .send({ ...newUser, name: "a".repeat(200_000) })
      .expect(413);
  });
});

describe("POST /api/auth/login и GET /api/auth/me", () => {
  test("200: выдаёт JWT, с которым доступен профиль", async () => {
    const login = await api()
      .post("/api/auth/login")
      .send({ email: "student@test.kz", password: PASSWORD })
      .expect(200);

    expect(login.body.data.tokenType).toBe("Bearer");
    expect(login.headers["cache-control"]).toBe("no-store");
    expect(jwt.decode(login.body.data.accessToken)).toMatchObject({
      sub: String(data.student.id),
      role: "user"
    });

    const me = await api().get("/api/auth/me").set(bearer(login.body.data.accessToken)).expect(200);
    expect(me.body.data.email).toBe("student@test.kz");
    expect(me.body.data).not.toHaveProperty("passwordHash");
  });

  test("401: неверный пароль и неизвестный email дают одинаковый ответ", async () => {
    const wrong = await api()
      .post("/api/auth/login")
      .send({ email: "student@test.kz", password: "wrong-password1" })
      .expect(401);
    const unknown = await api()
      .post("/api/auth/login")
      .send({ email: "nobody@test.kz", password: PASSWORD })
      .expect(401);

    expect(wrong.body).toEqual(unknown.body);
  });

  test("401: без токена", async () => {
    const response = await api().get("/api/auth/me").expect(401);
    expect(response.headers["www-authenticate"]).toBe("Bearer");
  });

  test.each([
    ["не Bearer", "Basic abc"],
    ["пустой токен", "Bearer "],
    ["мусор", "Bearer abc.def.ghi"]
  ])("401: %s", async (_name, header) => {
    await api().get("/api/auth/me").set("Authorization", header).expect(401);
  });

  test("401: токен с чужой подписью", async () => {
    const forged = jwt.sign({ role: "admin" }, "x".repeat(40), {
      subject: String(data.student.id),
      issuer: "online-courses",
      audience: "online-courses-api"
    });

    await api().get("/api/auth/me").set(bearer(forged)).expect(401);
  });

  test("401: пользователь удалён после выдачи токена", async () => {
    await prisma.user.delete({ where: { id: data.other.id } });
    await api().get("/api/auth/me").set(bearer(data.other.token)).expect(401);
  });

  test("роль берётся из базы: повышение прав действует без нового токена", async () => {
    await api().get("/api/orders").set(bearer(data.student.token)).expect(403);
    await prisma.user.update({ where: { id: data.student.id }, data: { role: "admin" } });
    await api().get("/api/orders").set(bearer(data.student.token)).expect(200);
  });
});
