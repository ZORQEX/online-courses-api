import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import { buildCourseFilter, createCourseService } from "../../services/courseService.js";

describe("buildCourseFilter", () => {
  test("гость получает только опубликованные курсы", () => {
    expect(buildCourseFilter({}, undefined)).toEqual({ isPublished: true });
    expect(buildCourseFilter({}, { role: "user" })).toEqual({ isPublished: true });
  });

  test("администратор — без ограничения", () => {
    expect(buildCourseFilter({}, { role: "admin" })).toEqual({});
  });

  test("объединяет поиск, уровень, категорию и цену", () => {
    const where = buildCourseFilter(
      { search: "sql", level: "beginner", categoryId: 3, minPrice: 0, maxPrice: 100 },
      { role: "admin" }
    );

    expect(where).toMatchObject({ level: "beginner", categoryId: 3, price: { gte: 0, lte: 100 } });
    expect(where.OR).toHaveLength(2);
  });
});

describe("courseService", () => {
  let db;
  let images;
  let service;

  beforeEach(() => {
    db = {
      course: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn()
      },
      category: { findUnique: jest.fn() },
      enrollment: { count: jest.fn().mockResolvedValue(0) }
    };
    images = { saveCover: jest.fn().mockResolvedValue("/uploads/covers/new.png"), removeCover: jest.fn() };
    service = createCourseService({ db, images });
  });

  test("list считает страницы и смещение", async () => {
    db.course.count.mockResolvedValue(21);

    const { meta } = await service.list({ page: 3, limit: 5 });

    expect(meta).toEqual({ page: 3, limit: 5, total: 21, totalPages: 5 });
    expect(db.course.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 10, take: 5 }));
  });

  test("черновик скрыт от гостя", async () => {
    db.course.findUnique.mockResolvedValue({ id: 1, isPublished: false });

    await expect(service.getById(1)).rejects.toMatchObject({ status: 404 });
    await expect(service.getById(1, { role: "admin" })).resolves.toMatchObject({ id: 1 });
  });

  test("скрытый курс доступен только записанному студенту", async () => {
    db.course.findUnique.mockResolvedValue({ id: 1, isPublished: false });
    db.enrollment.findFirst = jest.fn().mockResolvedValueOnce({ id: 7 }).mockResolvedValueOnce(null);

    await expect(service.getById(1, { id: 2, role: "user" })).resolves.toMatchObject({ id: 1 });
    await expect(service.getById(1, { id: 3, role: "user" })).rejects.toMatchObject({ status: 404 });
  });

  test("create с несуществующей категорией — 400", async () => {
    db.category.findUnique.mockResolvedValue(null);

    await expect(service.create({ categoryId: 9 })).rejects.toMatchObject({ status: 400 });
    expect(db.course.create).not.toHaveBeenCalled();
  });

  test("повтор названия — 409", async () => {
    db.category.findUnique.mockResolvedValue({ id: 1 });
    db.course.create.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));

    await expect(service.create({ categoryId: 1 })).rejects.toMatchObject({ status: 409 });
  });

  test("курс с записями не удаляется", async () => {
    db.course.findUnique.mockResolvedValue({ id: 1 });
    db.enrollment.count.mockResolvedValue(2);

    await expect(service.remove(1)).rejects.toMatchObject({ status: 409 });
    expect(db.course.delete).not.toHaveBeenCalled();
  });

  test("новая обложка удаляет прежнюю", async () => {
    db.course.findUnique.mockResolvedValue({ id: 1, coverUrl: "/uploads/covers/old.png" });
    db.course.update.mockResolvedValue({ id: 1 });

    await service.setCover(1, Buffer.from(""));

    expect(images.removeCover).toHaveBeenCalledWith("/uploads/covers/old.png");
  });

  test("если запись в базу не удалась, новый файл удаляется", async () => {
    db.course.findUnique.mockResolvedValue({ id: 1, coverUrl: "/uploads/covers/old.png" });
    db.course.update.mockRejectedValue(new Error("db down"));

    await expect(service.setCover(1, Buffer.from(""))).rejects.toThrow("db down");
    expect(images.removeCover).toHaveBeenCalledWith("/uploads/covers/new.png");
    expect(images.removeCover).not.toHaveBeenCalledWith("/uploads/covers/old.png");
  });
});

describe("courseService: карточка курса", () => {
  test("вместо текстов задания и вопроса сообщает только об их наличии", async () => {
    const db = {
      course: {
        findUnique: jest.fn().mockResolvedValue({
          id: 1,
          isPublished: true,
          lessons: [{ id: 3, title: "Урок", task: "Задание", quizQuestion: null }]
        })
      }
    };

    const course = await createCourseService({ db, images: {} }).getById(1);

    expect(course.lessons).toEqual([{ id: 3, title: "Урок", hasTask: true, hasQuiz: false }]);
  });
});
