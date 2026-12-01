import { afterAll, beforeEach, describe, expect, test } from "@jest/globals";
import { api, bearer, prisma, seedBasics } from "../support/fixtures.js";

let data;
let input;

beforeEach(async () => {
  data = await seedBasics();
  input = {
    title: "Новый курс",
    description: "Описание нового курса",
    price: 15000,
    level: "beginner",
    categoryId: data.category.id
  };
});

afterAll(() => prisma.$disconnect());

describe("чтение курсов", () => {
  test("200: гость видит только опубликованные курсы с категорией", async () => {
    const response = await api().get("/api/courses").expect(200);

    expect(response.body.data.map((course) => course.title).sort()).toEqual(["Бесплатный курс", "Платный курс"]);
    expect(response.body.data[0].category).toEqual({ id: data.category.id, name: "Веб", slug: "web" });
    expect(response.body.meta).toEqual({ page: 1, limit: 9, total: 2, totalPages: 1 });
  });

  test("200: администратор видит и черновики", async () => {
    const response = await api().get("/api/courses").set(bearer(data.admin.token)).expect(200);
    expect(response.body.meta.total).toBe(3);
  });

  test.each([
    ["search=бесплат", ["Бесплатный курс"]],
    ["level=intermediate", ["Бесплатный курс"]],
    ["minPrice=1", ["Платный курс"]],
    ["maxPrice=0", ["Бесплатный курс"]],
    ["sort=price_desc", ["Платный курс", "Бесплатный курс"]],
    ["sort=price_asc&limit=1&page=2", ["Платный курс"]]
  ])("200: фильтр %s", async (query, titles) => {
    const response = await api().get(`/api/courses?${encodeURI(query)}`).expect(200);
    expect(response.body.data.map((course) => course.title)).toEqual(titles);
  });

  test.each([
    "page=0",
    "limit=1000",
    "level=guru",
    "categoryId=abc",
    "sort=random",
    "level=beginner&level=advanced",
    "categoryId=1&categoryId=2",
    "sort=title&sort=newest",
    "page=1&page=2",
    "search=a&search=b",
    "search=a%00b"
  ])(
    "400: неверный параметр %s",
    async (query) => {
      await api().get(`/api/courses?${query}`).expect(400);
    }
  );

  test("200: карточка содержит программу, но не тексты уроков", async () => {
    const response = await api().get(`/api/courses/${data.paid.id}`).expect(200);

    expect(response.body.data.lessons).toEqual([
      {
        id: data.lesson.id,
        title: "Первый урок",
        position: 1,
        durationMinutes: 20,
        hasTask: true,
        hasQuiz: true
      }
    ]);
    expect(response.body.data.author).toMatchObject({ name: "Автор Тестов" });
    expect(response.body.data).toMatchObject({ outcomes: ["Проверять API"], project: "Итоговый проект" });
    expect(JSON.stringify(response.body)).not.toMatch(/Секретн|Сколько будет/);
  });

  test("404: курса нет, 400: неверный id", async () => {
    await api().get("/api/courses/999999").expect(404);
    await api().get("/api/courses/abc").expect(400);
  });

  test("черновик: 404 для гостя и студента, 200 для администратора", async () => {
    const url = `/api/courses/${data.draft.id}`;
    await api().get(url).expect(404);
    await api().get(url).set(bearer(data.student.token)).expect(404);
    await api().get(url).set(bearer(data.admin.token)).expect(200);
  });
});

describe("курс, снятый с публикации", () => {
  test("остаётся доступен записанному студенту и скрыт от остальных", async () => {
    await api().post("/api/orders").set(bearer(data.student.token)).send({ courseIds: [data.paid.id] }).expect(201);
    await api()
      .patch(`/api/courses/${data.paid.id}`)
      .set(bearer(data.admin.token))
      .send({ isPublished: false })
      .expect(200);

    for (const url of [`/api/courses/${data.paid.id}`, `/api/courses/${data.paid.id}/lessons`]) {
      await api().get(url).set(bearer(data.student.token)).expect(200);
      await api().get(url).set(bearer(data.other.token)).expect(404);
      await api().get(url).expect(404);
    }
  });
});

describe("POST /api/courses", () => {
  test("401 без токена, 403 для студента, в базе ничего не появляется", async () => {
    await api().post("/api/courses").send(input).expect(401);
    await api().post("/api/courses").set(bearer(data.student.token)).send(input).expect(403);

    expect(await prisma.course.count()).toBe(3);
  });

  test("201: администратор создаёт курс", async () => {
    const response = await api().post("/api/courses").set(bearer(data.admin.token)).send(input).expect(201);

    expect(response.body.data).toMatchObject({ title: "Новый курс", price: 15000, isPublished: true });
    expect(response.headers.location).toBe(`/api/courses/${response.body.data.id}`);
  });

  test.each([
    ["пустое тело", {}],
    ["цена строкой", { price: "100" }],
    ["отрицательная цена", { price: -1 }],
    ["дробная цена", { price: 10.5 }],
    ["неизвестный уровень", { level: "guru" }],
    ["короткое название", { title: "a" }],
    ["isPublished строкой", { isPublished: "yes" }],
    ["несуществующая категория", { categoryId: 999999 }],
    ["уровень массивом", { level: ["beginner"] }],
    ["нулевой байт в названии", { title: "abc\u0000def" }]
  ])("400: %s", async (_name, change) => {
    const body = Object.keys(change).length ? { ...input, ...change } : {};
    await api().post("/api/courses").set(bearer(data.admin.token)).send(body).expect(400);
  });

  test("409: название уже занято", async () => {
    await api()
      .post("/api/courses")
      .set(bearer(data.admin.token))
      .send({ ...input, title: "Платный курс" })
      .expect(409);
  });
});

describe("PATCH и DELETE /api/courses/:id", () => {
  test("200: изменяет только переданные разрешённые поля", async () => {
    const response = await api()
      .patch(`/api/courses/${data.paid.id}`)
      .set(bearer(data.admin.token))
      .send({ price: 25000, id: 777, coverUrl: "https://evil.example/x.png" })
      .expect(200);

    expect(response.body.data).toMatchObject({ id: data.paid.id, price: 25000, coverUrl: null, title: "Платный курс" });
  });

  test("400 пустой PATCH, 403 студент, 404 нет курса, 409 занятое название", async () => {
    const url = `/api/courses/${data.paid.id}`;
    await api().patch(url).set(bearer(data.admin.token)).send({}).expect(400);
    await api().patch(url).set(bearer(data.student.token)).send({ price: 1 }).expect(403);
    await api().patch("/api/courses/999999").set(bearer(data.admin.token)).send({ price: 1 }).expect(404);
    await api().patch(url).set(bearer(data.admin.token)).send({ title: "Бесплатный курс" }).expect(409);
  });

  test("200: удаляет курс вместе с уроками, повторно 404", async () => {
    const url = `/api/courses/${data.paid.id}`;
    await api().delete(url).set(bearer(data.admin.token)).expect(200);
    await api().delete(url).set(bearer(data.admin.token)).expect(404);

    expect(await prisma.lesson.count()).toBe(0);
  });

  test("401 и 403 при удалении", async () => {
    await api().delete(`/api/courses/${data.paid.id}`).expect(401);
    await api().delete(`/api/courses/${data.paid.id}`).set(bearer(data.student.token)).expect(403);
  });

  test("409: курс с записями студентов не удаляется", async () => {
    await api().post("/api/orders").set(bearer(data.student.token)).send({ courseIds: [data.paid.id] }).expect(201);
    await api().delete(`/api/courses/${data.paid.id}`).set(bearer(data.admin.token)).expect(409);
  });
});

describe("категории", () => {
  test("200: список с числом видимых курсов и категория со связанными курсами", async () => {
    const list = await api().get("/api/categories").expect(200);
    expect(list.body.data[0]._count.courses).toBe(2);

    const one = await api().get(`/api/categories/${data.category.id}`).expect(200);
    expect(one.body.data.courses).toHaveLength(2);
    await api().get("/api/categories/999999").expect(404);
  });

  test("CRUD администратора: 201, 200, 409, 400", async () => {
    const admin = bearer(data.admin.token);
    const body = { name: "Дизайн", slug: "design" };
    const created = await api().post("/api/categories").set(admin).send(body).expect(201);
    await api().post("/api/categories").set(admin).send(body).expect(409);
    await api().post("/api/categories").set(admin).send({ name: "X2", slug: "Не slug" }).expect(400);

    const url = `/api/categories/${created.body.data.id}`;
    await api().patch(url).set(admin).send({ description: "Макеты" }).expect(200);
    await api().patch(url).set(admin).send({ name: "Веб" }).expect(409);
    await api().delete(url).set(admin).expect(200);
    await api().delete(url).set(admin).expect(404);
  });

  test("409: нельзя удалить категорию с курсами; 403 для студента", async () => {
    const url = `/api/categories/${data.category.id}`;
    await api().delete(url).set(bearer(data.admin.token)).expect(409);
    await api().delete(url).set(bearer(data.student.token)).expect(403);
  });
});
