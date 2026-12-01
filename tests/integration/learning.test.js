import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import { api, bearer, mailsTo, prisma, seedBasics } from "../support/fixtures.js";

let data;
let student;
let admin;

beforeEach(async () => {
  data = await seedBasics();
  student = bearer(data.student.token);
  admin = bearer(data.admin.token);
});

afterAll(() => prisma.$disconnect());

// Студент записан и оплатил платный курс.
async function enroll() {
  const order = await api().post("/api/orders").set(student).send({ courseIds: [data.paid.id] }).expect(201);
  await api()
    .patch(`/api/orders/${order.body.data.id}/status`)
    .set(admin)
    .send({ status: "paid" })
    .expect(200);
  return order.body.data.id;
}

const lessonUrl = () => `/api/lessons/${data.lesson.id}`;
const answer = (value, headers = student) =>
  api().post(`${lessonUrl()}/answer`).set(headers).send(value === undefined ? {} : { answer: value });

describe("урок с практикой и мини-тестом", () => {
  test("студент видит задание и варианты, но не верный ответ", async () => {
    await enroll();
    const response = await api().get(lessonUrl()).set(student).expect(200);

    expect(response.body.data).toMatchObject({
      task: "Секретное задание",
      tip: "Совет",
      quizOptions: ["3", "4", "5"],
      completed: false
    });
    expect(response.body.data).not.toHaveProperty("quizAnswer");
    expect(response.body.data).not.toHaveProperty("quizExplanation");
  });

  test("администратор видит верный ответ", async () => {
    const response = await api().get(lessonUrl()).set(admin).expect(200);
    expect(response.body.data.quizAnswer).toBe(1);
  });

  test("неверный ответ не засчитывает урок и не подсказывает", async () => {
    await enroll();
    const response = await answer(0).expect(200);

    expect(response.body.data).toEqual({ correct: false });
    expect(await prisma.lessonProgress.count()).toBe(0);
  });

  test("400 без ответа и с несуществующим вариантом, 401 и 403 без доступа", async () => {
    await answer(1).expect(403);
    await api().post(`${lessonUrl()}/answer`).send({ answer: 1 }).expect(401);
    await enroll();
    await answer(undefined).expect(400);
    await answer(5).expect(400);
    await answer("1").expect(400);
  });

  test("последний пройденный урок выдаёт сертификат один раз и присылает письмо", async () => {
    await enroll();
    const first = await answer(1).expect(200);

    expect(first.body.data).toMatchObject({
      correct: true,
      explanation: "Потому что четыре",
      progress: { completed: 1, total: 1, percent: 100 }
    });
    expect(first.body.data.certificateCode).toMatch(/^KS-[0-9A-Z]{4}-[0-9A-Z]{4}$/);

    const again = await answer(1).expect(200);
    expect(again.body.data.certificateCode).toBe(first.body.data.certificateCode);

    const certificates = (await mailsTo("student@test.kz")).filter((m) => m.subject.includes("сертификат"));
    expect(certificates).toHaveLength(1);

    const mine = await api().get("/api/enrollments/my").set(student).expect(200);
    expect(mine.body.data[0]).toMatchObject({
      progress: { percent: 100 },
      certificateCode: first.body.data.certificateCode
    });
  });

  test("сертификат проверяется без входа и перестаёт действовать после отмены заявки", async () => {
    const orderId = await enroll();
    const { certificateCode } = (await answer(1).expect(200)).body.data;

    const response = await api().get(`/api/certificates/${certificateCode.toLowerCase()}`).expect(200);
    expect(response.body.data).toMatchObject({
      studentName: "student",
      course: { title: "Платный курс" },
      author: { name: "Автор Тестов" },
      lessons: 1,
      minutes: 20
    });
    expect(JSON.stringify(response.body)).not.toContain("@test.kz");

    await api().patch(`/api/orders/${orderId}/status`).set(admin).send({ status: "cancelled" }).expect(200);
    await api().get(`/api/certificates/${certificateCode}`).expect(404);
  });

  test("404 для неизвестного номера, 400 для неверного формата", async () => {
    await api().get("/api/certificates/KS-AAAA-BBBB").expect(404);
    await api().get("/api/certificates/abc").expect(400);
  });

  test("в программе курса отмечаются пройденные уроки", async () => {
    await enroll();
    await answer(1).expect(200);

    const url = `/api/courses/${data.paid.id}/lessons`;
    const own = await api().get(url).set(student).expect(200);
    const guest = await api().get(url).expect(200);

    expect(own.body.data[0].completed).toBe(true);
    expect(guest.body.data[0].completed).toBe(false);
  });

  test("мини-тест редактируется согласованно", async () => {
    await api().patch(lessonUrl()).set(admin).send({ quizAnswer: 5 }).expect(400);
    await api().patch(lessonUrl()).set(admin).send({ quizOptions: ["один"] }).expect(400);
    await api().patch(lessonUrl()).set(admin).send({ quizOptions: [1, 2] }).expect(400);

    const cleared = await api().patch(lessonUrl()).set(admin).send({ quizQuestion: "" }).expect(200);
    expect(cleared.body.data).toMatchObject({ quizQuestion: null, quizOptions: [], quizAnswer: null });
  });
});

describe("авторы", () => {
  test("200: список и страница автора с его курсами доступны всем", async () => {
    const list = await api().get("/api/authors").expect(200);
    expect(list.body.data[0]).toMatchObject({ name: "Автор Тестов", _count: { courses: 1 } });

    const one = await api().get(`/api/authors/${data.author.id}`).expect(200);
    expect(one.body.data.courses[0].title).toBe("Платный курс");
    await api().get("/api/authors/999999").expect(404);
  });

  test("CRUD администратора: 201, 409, 400, 200, 403", async () => {
    const body = { name: "Новый Автор", headline: "Преподаёт", bio: "Подробная биография" };

    await api().post("/api/authors").set(student).send(body).expect(403);
    const created = await api().post("/api/authors").set(admin).send(body).expect(201);
    await api().post("/api/authors").set(admin).send(body).expect(409);
    await api().post("/api/authors").set(admin).send({ name: "X" }).expect(400);

    const url = `/api/authors/${created.body.data.id}`;
    await api().patch(url).set(admin).send({ quote: "Цитата" }).expect(200);
    await api().delete(url).set(admin).expect(200);
    await api().delete(`/api/authors/${data.author.id}`).set(admin).expect(409);
  });

  test("курсу назначается и снимается автор; несуществующий автор — 400", async () => {
    const url = `/api/courses/${data.free.id}`;

    await api().patch(url).set(admin).send({ authorId: 999999 }).expect(400);
    const set = await api()
      .patch(url)
      .set(admin)
      .send({ authorId: data.author.id, outcomes: ["Раз", "Два"], project: "Проект" })
      .expect(200);
    expect(set.body.data).toMatchObject({ author: { id: data.author.id }, outcomes: ["Раз", "Два"] });

    const cleared = await api().patch(url).set(admin).send({ authorId: null, project: "" }).expect(200);
    expect(cleared.body.data).toMatchObject({ author: null, project: null });
  });
});
