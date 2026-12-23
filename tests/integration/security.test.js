import { afterAll, describe, expect, test } from "@jest/globals";
import request from "supertest";
import { createApp } from "../../app.js";
import { api, prisma } from "../support/fixtures.js";

afterAll(() => prisma.$disconnect());

describe("служебные маршруты", () => {
  test("200: GET /api/health сообщает о состоянии базы", async () => {
    const response = await api().get("/api/health").expect(200);
    expect(response.body.data).toMatchObject({ status: "ok", database: "up" });
  });

  test("404 в формате JSON для неизвестного маршрута", async () => {
    const response = await api().get("/api/unknown").expect(404);
    expect(response.body.error.status).toBe(404);
  });
});

describe("защитные заголовки и CORS", () => {
  test("Helmet добавляет заголовки и скрывает X-Powered-By", async () => {
    const { headers } = await api().get("/api/health");

    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers).not.toHaveProperty("x-powered-by");
  });

  test("клиент отдаётся сервером, а обложки доступны и с другого адреса", async () => {
    const page = await api().get("/").expect(200);
    expect(page.text).toContain("Конспект");

    const cover = await api().get("/images/covers/default.svg").expect(200);
    expect(cover.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(page.headers["cross-origin-resource-policy"]).toBe("same-origin");
  });

  test("разрешённый origin получает Access-Control-Allow-Origin", async () => {
    const response = await api().get("/api/health").set("Origin", "http://localhost:5500");
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5500");
  });

  test("чужой origin не получает разрешения", async () => {
    const response = await api().get("/api/health").set("Origin", "https://evil.example");
    expect(response.headers).not.toHaveProperty("access-control-allow-origin");
  });

  test("preflight перечисляет методы и заголовки", async () => {
    const response = await api()
      .options("/api/courses")
      .set("Origin", "http://localhost:5500")
      .set("Access-Control-Request-Method", "PATCH")
      .expect(204);

    expect(response.headers["access-control-allow-methods"]).toBe("GET,POST,PUT,PATCH,DELETE");
    expect(response.headers["access-control-allow-headers"]).toBe("Content-Type,Authorization");
  });
});

describe("ограничение частоты запросов", () => {
  test("429 после превышения лимита входа", async () => {
    const limited = request(createApp({ rateLimitMax: 100, authRateLimitMax: 3 }));
    const attempt = () => limited.post("/api/auth/login").send({ email: "a@test.kz", password: "x" });

    for (let i = 0; i < 3; i += 1) await attempt().expect(401);
    const blocked = await attempt().expect(429);

    expect(blocked.body.error.status).toBe(429);
    expect(blocked.headers).toHaveProperty("ratelimit-policy");
  });

  test("общий лимит не распространяется на проверку состояния", async () => {
    const limited = request(createApp({ rateLimitMax: 1 }));

    await limited.get("/api/categories").expect(200);
    await limited.get("/api/categories").expect(429);
    await limited.get("/api/health").expect(200);
  });
});
