import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import { api, bearer, prisma, seedBasics } from "../support/fixtures.js";

let data;
let student;
let other;
let admin;

beforeEach(async () => {
  data = await seedBasics();
  student = bearer(data.student.token);
  other = bearer(data.other.token);
  admin = bearer(data.admin.token);
});

afterAll(() => prisma.$disconnect());

// Студент записывается на курс: платный оплачивает администратор, бесплатный открывается сразу.
async function enroll(headers, course) {
  const order = await api().post("/api/orders").set(headers).send({ courseIds: [course.id] }).expect(201);
  if (course.price > 0) {
    await api().patch(`/api/orders/${order.body.data.id}/status`).set(admin).send({ status: "paid" }).expect(200);
  }
}

const reviewsUrl = (course = data.paid) => `/api/courses/${course.id}/reviews`;
const save = (body, headers = student, course = data.paid) => api().put(`${reviewsUrl(course)}/my`).set(headers).send(body);

describe("список отзывов", () => {
  test("у курса без отзывов нули и пустое распределение", async () => {
    const response = await api().get(reviewsUrl()).expect(200);

    expect(response.body.data).toEqual([]);
    expect(response.body.meta).toMatchObject({
      total: 0,
      average: 0,
      count: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
    });
  });

  test("отзывы идут от новых к старым, без почты автора, свой помечен own", async () => {
    await enroll(student, data.paid);
    await enroll(other, data.paid);
    await save({ rating: 5, comment: "Отлично" }).expect(201);
    await save({ rating: 3 }, other).expect(201);

    const response = await api().get(reviewsUrl()).set(student).expect(200);

    expect(response.body.data.map((item) => item.rating)).toEqual([3, 5]);
    expect(response.body.data.map((item) => item.own)).toEqual([false, true]);
    expect(JSON.stringify(response.body)).not.toContain("@test.kz");
    expect(response.body.meta).toMatchObject({ total: 2, average: 4, count: 2, distribution: { 5: 1, 3: 1, 4: 0 } });
  });

  test("страницы разбивают список", async () => {
    await enroll(student, data.paid);
    await enroll(other, data.paid);
    await save({ rating: 5 }).expect(201);
    await save({ rating: 4 }, other).expect(201);

    const response = await api().get(`${reviewsUrl()}?limit=1&page=2`).expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta).toMatchObject({ page: 2, limit: 1, total: 2, totalPages: 2 });
  });

  test("скрытый курс для гостя не существует", async () => {
    await api().get(reviewsUrl(data.draft)).expect(404);
    await api().get(reviewsUrl(data.draft)).set(admin).expect(200);
  });

  test("повторяющийся параметр и неверный номер курса дают 400", async () => {
    await api().get(`${reviewsUrl()}?limit=1&limit=2`).expect(400);
    await api().get("/api/courses/abc/reviews").expect(400);
  });
});

describe("свой отзыв", () => {
  test("гость получает 401, не записанный студент — 403", async () => {
    await api().put(`${reviewsUrl()}/my`).send({ rating: 5 }).expect(401);
    await api().get(`${reviewsUrl()}/my`).expect(401);

    const response = await save({ rating: 5 }).expect(403);
    expect(response.body.error.message).toMatch(/после записи/);
  });

  test("администратор не может оставить отзыв, у него нет записи", async () => {
    await save({ rating: 5 }, admin).expect(403);
  });

  test("отменённая запись не даёт права на отзыв", async () => {
    await enroll(student, data.paid);
    await api().patch(`/api/orders/${(await prisma.order.findFirst()).id}/status`).set(admin).send({ status: "cancelled" }).expect(200);

    await save({ rating: 5 }).expect(403);
  });

  test("первый отзыв создаётся (201), повторный заменяет прежний (200)", async () => {
    await enroll(student, data.paid);

    const created = await save({ rating: 4, comment: "  Хороший курс  " }).expect(201);
    expect(created.body.data).toMatchObject({ rating: 4, comment: "Хороший курс", own: true });

    const updated = await save({ rating: 2 }).expect(200);
    expect(updated.body.data).toMatchObject({ rating: 2, comment: null });

    expect(await prisma.review.count()).toBe(1);
    const course = await prisma.course.findUnique({ where: { id: data.paid.id } });
    expect(course).toMatchObject({ ratingAvg: 2, ratingCount: 1 });
  });

  test("средняя оценка округляется до двух знаков", async () => {
    await enroll(student, data.paid);
    await enroll(other, data.paid);
    await save({ rating: 5 }).expect(201);
    await save({ rating: 4 }, other).expect(201);
    const third = await prisma.user.create({
      data: { name: "Третий", email: "third@test.kz", passwordHash: "x", emailVerified: true }
    });
    const order = await prisma.order.create({ data: { userId: third.id, status: "paid", total: 0 } });
    await prisma.enrollment.create({ data: { userId: third.id, courseId: data.paid.id, orderId: order.id, price: 0 } });
    await prisma.review.create({ data: { userId: third.id, courseId: data.paid.id, rating: 4 } });
    await save({ rating: 5 }).expect(200);

    // Пересчёт идёт по всем отзывам: (5 + 4 + 4) / 3 = 4,33.
    const course = await prisma.course.findUnique({ where: { id: data.paid.id } });
    expect(course).toMatchObject({ ratingAvg: 4.33, ratingCount: 3 });
  });

  test.each([
    [{ rating: 0 }, "rating"],
    [{ rating: 6 }, "rating"],
    [{ rating: "5" }, "rating"],
    [{ rating: 4.5 }, "rating"],
    [{}, "rating"],
    [{ rating: 5, comment: "а".repeat(1001) }, "comment"],
    [{ rating: 5, comment: 5 }, "comment"]
  ])("неверное тело %j даёт 400 по полю %s", async (body, field) => {
    await enroll(student, data.paid);
    const response = await save(body).expect(400);

    expect(response.body.error.details.map((item) => item.field)).toContain(field);
    expect(await prisma.review.count()).toBe(0);
  });

  test("запрос не в формате JSON отклоняется", async () => {
    await enroll(student, data.paid);
    await api().put(`${reviewsUrl()}/my`).set(student).type("text/plain").send("rating=5").expect(400);
  });

  test("GET /my возвращает свой отзыв и признак canReview", async () => {
    const before = await api().get(`${reviewsUrl()}/my`).set(student).expect(200);
    expect(before.body).toEqual({ data: null, meta: { canReview: false } });

    await enroll(student, data.paid);
    await save({ rating: 5, comment: "Супер" }).expect(201);

    const after = await api().get(`${reviewsUrl()}/my`).set(student).expect(200);
    expect(after.body.data).toMatchObject({ rating: 5, comment: "Супер" });
    expect(after.body.meta.canReview).toBe(true);
  });

  test("студент удаляет свой отзыв, рейтинг сбрасывается; повторное удаление — 404", async () => {
    await enroll(student, data.paid);
    await save({ rating: 5 }).expect(201);

    await api().delete(`${reviewsUrl()}/my`).set(student).expect(200);
    const course = await prisma.course.findUnique({ where: { id: data.paid.id } });
    expect(course).toMatchObject({ ratingAvg: 0, ratingCount: 0 });

    await api().delete(`${reviewsUrl()}/my`).set(student).expect(404);
  });

  test("чужой отзыв своим маршрутом не удалить", async () => {
    await enroll(student, data.paid);
    await save({ rating: 5 }).expect(201);

    await api().delete(`${reviewsUrl()}/my`).set(other).expect(404);
    expect(await prisma.review.count()).toBe(1);
  });
});

describe("модерация", () => {
  test("администратор удаляет любой отзыв, студент не может", async () => {
    await enroll(student, data.paid);
    await save({ rating: 1, comment: "Плохо" }).expect(201);
    const { id } = await prisma.review.findFirst();

    await api().delete(`/api/reviews/${id}`).set(other).expect(403);
    await api().delete(`/api/reviews/${id}`).expect(401);

    const response = await api().delete(`/api/reviews/${id}`).set(admin).expect(200);
    expect(response.body.data).toEqual({ id, courseId: data.paid.id, deleted: true });

    const course = await prisma.course.findUnique({ where: { id: data.paid.id } });
    expect(course).toMatchObject({ ratingAvg: 0, ratingCount: 0 });
    await api().delete(`/api/reviews/${id}`).set(admin).expect(404);
  });

  test("неверный идентификатор отзыва даёт 400", async () => {
    await api().delete("/api/reviews/abc").set(admin).expect(400);
  });
});

describe("каталог", () => {
  test("в карточке и списке есть средняя оценка и число отзывов", async () => {
    await enroll(student, data.paid);
    await save({ rating: 4 }).expect(201);

    const card = await api().get(`/api/courses/${data.paid.id}`).expect(200);
    expect(card.body.data).toMatchObject({ ratingAvg: 4, ratingCount: 1 });

    const list = await api().get("/api/courses").expect(200);
    const found = list.body.data.find((item) => item.id === data.paid.id);
    expect(found).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
  });

  test("sort=rating ставит лучше оценённые курсы выше", async () => {
    await enroll(student, data.paid);
    await enroll(other, data.free);
    await save({ rating: 2 }).expect(201);
    await save({ rating: 5 }, other, data.free).expect(201);

    const response = await api().get("/api/courses?sort=rating").expect(200);
    expect(response.body.data.map((item) => item.title)).toEqual(["Бесплатный курс", "Платный курс"]);
  });

  test("клиент не может записать рейтинг курса напрямую", async () => {
    const response = await api()
      .patch(`/api/courses/${data.paid.id}`)
      .set(admin)
      .send({ title: "Платный курс", ratingAvg: 5, ratingCount: 100 })
      .expect(200);

    expect(response.body.data).toMatchObject({ ratingAvg: 0, ratingCount: 0 });
  });

  test("удаление курса без записей убирает и его отзывы вместе с курсом", async () => {
    const course = await prisma.course.create({
      data: { title: "Пустой", description: "Описание тестового курса", price: 0, categoryId: data.category.id }
    });
    await prisma.review.create({ data: { userId: data.student.id, courseId: course.id, rating: 5 } });

    await api().delete(`/api/courses/${course.id}`).set(admin).expect(200);
    expect(await prisma.review.count({ where: { courseId: course.id } })).toBe(0);
  });
});
