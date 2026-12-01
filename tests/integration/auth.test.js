import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import jwt from "jsonwebtoken";
import {
  PASSWORD,
  api,
  bearer,
  lastCode,
  mailsTo,
  prisma,
  seedBasics
} from "../support/fixtures.js";

let data;

beforeEach(async () => {
  data = await seedBasics();
});

afterAll(() => prisma.$disconnect());

const newUser = { name: "Новый Студент", email: "new@test.kz", password: PASSWORD };

describe("POST /api/auth/register", () => {
  test("201: создаёт пользователя и не возвращает хеш пароля", async () => {
    const response = await api().post("/api/auth/register").send(newUser).expect(201);

    expect(response.body.data).toMatchObject({
      email: "new@test.kz",
      role: "user",
      verificationRequired: true,
      emailSent: true,
      sentTo: "n***w@test.kz"
    });
    expect(response.body.data).not.toHaveProperty("accessToken");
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

const register = () => api().post("/api/auth/register").send(newUser).expect(201);
const verify = (code, email = newUser.email) => api().post("/api/auth/verify").send({ email, code });
const login = (password = PASSWORD, email = newUser.email) =>
  api().post("/api/auth/login").send({ email, password });
const wrong = (code) => (code === "000000" ? "111111" : "000000");

describe("подтверждение почты", () => {
  test("письмо с кодом уходит на адрес регистрации, в базе только хеш кода", async () => {
    await register();
    const [message] = await mailsTo(newUser.email);
    const code = await lastCode(newUser.email);

    expect(message.subject).toContain(code);
    expect(message.html).toContain(code);

    const stored = await prisma.emailCode.findFirst();
    expect(stored.codeHash).toHaveLength(64);
    expect(stored.codeHash).not.toContain(code);
  });

  test("403 EMAIL_NOT_VERIFIED до подтверждения; неверный пароль по-прежнему 401", async () => {
    await register();

    const response = await login().expect(403);
    expect(response.body.error.code).toBe("EMAIL_NOT_VERIFIED");
    await login("wrong-password1").expect(401);
  });

  test("200: верный код выдаёт токен и открывает вход; повторно код не действует", async () => {
    await register();
    const code = await lastCode(newUser.email);

    const response = await verify(code).expect(200);
    expect(response.body.data.user.email).toBe(newUser.email);
    await api().get("/api/auth/me").set(bearer(response.body.data.accessToken)).expect(200);

    await verify(code).expect(400);
    await login().expect(200);
  });

  test("400: неверный код; после пяти попыток не действует и верный", async () => {
    await register();
    const code = await lastCode(newUser.email);

    for (let i = 0; i < 5; i += 1) await verify(wrong(code)).expect(400);

    const response = await verify(code).expect(400);
    expect(response.body.error.message).toContain("Слишком много попыток");
  });

  test("400: просроченный код", async () => {
    await register();
    const code = await lastCode(newUser.email);
    await prisma.emailCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    await verify(code).expect(400);
  });

  test.each(["12345", "abcdef", 123456])("400: код %p не из шести цифр", async (code) => {
    await verify(code).expect(400);
  });

  test("повторная отправка: не чаще раза в минуту", async () => {
    await register();
    await api().post("/api/auth/resend").send({ email: newUser.email }).expect(200);
    expect(await mailsTo(newUser.email)).toHaveLength(1);

    await prisma.emailCode.updateMany({ data: { createdAt: new Date(Date.now() - 61_000) } });
    await api().post("/api/auth/resend").send({ email: newUser.email }).expect(200);
    expect(await mailsTo(newUser.email)).toHaveLength(2);
  });

  test("ответ не выдаёт, зарегистрирован ли адрес", async () => {
    const known = await api().post("/api/auth/resend").send({ email: "student@test.kz" }).expect(200);
    const unknown = await api().post("/api/auth/resend").send({ email: "nobody@test.kz" }).expect(200);

    expect(known.body).toEqual(unknown.body);
    expect(await mailsTo("nobody@test.kz")).toHaveLength(0);
    expect(await mailsTo("student@test.kz")).toHaveLength(0);
  });
});

describe("восстановление пароля", () => {
  const forgot = (email) => api().post("/api/auth/password/forgot").send({ email }).expect(200);
  const reset = (code, password = "NewPassw0rd") =>
    api().post("/api/auth/password/reset").send({ email: "student@test.kz", code, password });

  test("код из письма задаёт новый пароль, старый перестаёт работать", async () => {
    await forgot("student@test.kz");
    const code = await lastCode("student@test.kz");

    const response = await reset(code).expect(200);
    expect(response.body.data.accessToken).toBeDefined();

    await login(PASSWORD, "student@test.kz").expect(401);
    await login("NewPassw0rd", "student@test.kz").expect(200);
    await reset(code, "OtherPassw0rd").expect(400);
  });

  test("400: неверный код и слабый пароль", async () => {
    await forgot("student@test.kz");
    const code = await lastCode("student@test.kz");

    await reset(wrong(code)).expect(400);
    await reset(code, "короткий").expect(400);
  });

  test("неподтверждённый аккаунт после смены пароля считается подтверждённым", async () => {
    await register();
    await forgot(newUser.email);
    const message = (await mailsTo(newUser.email)).at(-1);
    const code = message.text.match(/Код: (\d{6})/)[1];

    await api()
      .post("/api/auth/password/reset")
      .send({ email: newUser.email, code, password: "NewPassw0rd" })
      .expect(200);
    await login("NewPassw0rd").expect(200);
  });

  test("неизвестный адрес: тот же ответ, письмо не отправляется", async () => {
    const response = await forgot("nobody@test.kz");

    expect(response.body.data.message).toContain("Если такой адрес зарегистрирован");
    expect(await mailsTo("nobody@test.kz")).toHaveLength(0);
  });
});
