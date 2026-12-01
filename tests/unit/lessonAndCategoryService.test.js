import { describe, expect, jest, test } from "@jest/globals";
import { createCategoryService } from "../../services/categoryService.js";
import { createLessonService, normalizeQuiz } from "../../services/lessonService.js";

describe("lessonService: доступ к материалам", () => {
  const lessonDb = (enrollment) => ({
    lesson: { findUnique: jest.fn().mockResolvedValue({ id: 1, courseId: 4, content: "текст" }) },
    enrollment: { findFirst: jest.fn().mockResolvedValue(enrollment) },
    lessonProgress: { findUnique: jest.fn().mockResolvedValue(null) }
  });

  test("без оплаченной записи — 403", async () => {
    const service = createLessonService({ db: lessonDb(null) });

    await expect(service.getById(1, { id: 2, role: "user" })).rejects.toMatchObject({ status: 403 });
  });

  test("с оплаченной записью урок открыт, запрос ограничен владельцем", async () => {
    const db = lessonDb({ id: 10 });
    const service = createLessonService({ db });

    await expect(service.getById(1, { id: 2, role: "user" })).resolves.toMatchObject({ content: "текст" });
    expect(db.enrollment.findFirst.mock.calls[0][0].where).toEqual({
      userId: 2,
      courseId: 4,
      isActive: true,
      order: { status: "paid" }
    });
  });

  test("администратору запись не нужна", async () => {
    const db = lessonDb(null);
    const service = createLessonService({ db });

    await service.getById(1, { id: 1, role: "admin" });
    expect(db.enrollment.findFirst).not.toHaveBeenCalled();
  });
});

describe("categoryService", () => {
  test("категория с курсами не удаляется", async () => {
    const db = {
      category: { findUnique: jest.fn().mockResolvedValue({ id: 1 }), delete: jest.fn() },
      course: { count: jest.fn().mockResolvedValue(3) }
    };

    await expect(createCategoryService({ db }).remove(1)).rejects.toMatchObject({ status: 409 });
    expect(db.category.delete).not.toHaveBeenCalled();
  });
});

describe("мини-тест урока", () => {
  const lesson = { id: 1, courseId: 4, quizQuestion: "?", quizOptions: ["а", "б"], quizAnswer: 1 };
  const setup = () => {
    const progress = { complete: jest.fn().mockResolvedValue({ progress: {}, certificateCode: null }) };
    const db = { lesson: { findUnique: jest.fn().mockResolvedValue(lesson) } };
    return { progress, service: createLessonService({ db, progress }) };
  };
  const admin = { id: 1, role: "admin" };

  test("неверный вариант не засчитывает урок", async () => {
    const { service, progress } = setup();

    await expect(service.answer(1, admin, 0)).resolves.toEqual({ correct: false });
    expect(progress.complete).not.toHaveBeenCalled();
  });

  test("верный вариант засчитывает урок", async () => {
    const { service, progress } = setup();

    await expect(service.answer(1, admin, 1)).resolves.toMatchObject({ correct: true });
    expect(progress.complete).toHaveBeenCalledWith(admin, lesson);
  });

  test("normalizeQuiz требует варианты и номер в пределах списка", () => {
    expect(() => normalizeQuiz({ quizQuestion: "?" })).toThrow("два варианта");
    expect(() => normalizeQuiz({ quizQuestion: "?", quizOptions: ["а", "б"], quizAnswer: 2 })).toThrow("номер");
    expect(normalizeQuiz({ title: "x" })).toEqual({ title: "x" });
    expect(normalizeQuiz({ quizQuestion: null }, lesson)).toMatchObject({ quizOptions: [], quizAnswer: null });
  });
});
