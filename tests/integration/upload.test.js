import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import { readdir, rm } from "node:fs/promises";
import { api, bearer, prisma, seedBasics } from "../support/fixtures.js";

// Настоящий PNG 1×1 пиксель.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

let data;
let url;

beforeEach(async () => {
  await rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
  data = await seedBasics();
  url = `/api/courses/${data.paid.id}/cover`;
});

afterAll(async () => {
  await rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
  await prisma.$disconnect();
});

const storedFiles = () => readdir(process.env.UPLOAD_DIR).catch(() => []);
const upload = (buffer, options, user = data.admin) =>
  api().post(url).set(bearer(user.token)).attach("image", buffer, options);

describe("POST /api/courses/:id/cover", () => {
  test("200: сохраняет файл под случайным именем и отдаёт его", async () => {
    const response = await upload(PNG, { filename: "../../etc/passwd.png", contentType: "image/png" }).expect(200);
    const { coverUrl } = response.body.data;

    expect(coverUrl).toMatch(/^\/uploads\/covers\/[0-9a-f-]{36}\.png$/);
    const file = await api().get(coverUrl).expect(200);
    expect(file.headers["content-type"]).toBe("image/png");
    expect(file.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  test("замена обложки удаляет старый файл", async () => {
    await upload(PNG, { filename: "a.png", contentType: "image/png" }).expect(200);
    await upload(PNG, { filename: "b.png", contentType: "image/png" }).expect(200);

    expect(await storedFiles()).toHaveLength(1);
  });

  test("удаление курса удаляет его обложку", async () => {
    await upload(PNG, { filename: "a.png", contentType: "image/png" }).expect(200);
    await api().delete(`/api/courses/${data.paid.id}`).set(bearer(data.admin.token)).expect(200);

    expect(await storedFiles()).toHaveLength(0);
  });

  test("400: текст, переименованный в PNG", async () => {
    await upload(Buffer.from("<script>alert(1)</script>"), { filename: "x.png", contentType: "image/png" }).expect(400);
    expect(await storedFiles()).toHaveLength(0);
  });

  test("400: недопустимый тип файла", async () => {
    await upload(Buffer.from("<svg/>"), { filename: "x.svg", contentType: "image/svg+xml" }).expect(400);
  });

  test("413: файл больше 2 МБ", async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    await upload(big, { filename: "big.png", contentType: "image/png" }).expect(413);
  });

  test("400: файл не передан или поле названо иначе", async () => {
    await api().post(url).set(bearer(data.admin.token)).expect(400);
    await api().post(url).set(bearer(data.admin.token)).attach("photo", PNG, "a.png").expect(400);
  });

  test("401 и 403: посторонние ничего не загружают", async () => {
    await api().post(url).expect(401);
    await upload(PNG, { filename: "a.png", contentType: "image/png" }, data.student).expect(403);
    expect(await storedFiles()).toHaveLength(0);
  });

  test("404: нет такого курса", async () => {
    url = "/api/courses/999999/cover";
    await upload(PNG, { filename: "a.png", contentType: "image/png" }).expect(404);
    expect(await storedFiles()).toHaveLength(0);
  });
});
