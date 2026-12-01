import { prisma } from "../config/prisma.js";
import { badRequest, conflict, forbidden, notFound } from "../errors/AppError.js";
import { canViewCourse } from "./courseAccess.js";
import { progressService } from "./progressService.js";

const NOT_FOUND = "Урок не найден";
const DUPLICATE = "В этом курсе уже есть урок с таким номером";

// Приводит поля мини-теста в согласованное состояние: вопрос, 2–6 вариантов и номер верного.
// Пустой вопрос удаляет тест целиком.
export function normalizeQuiz(data, current = {}) {
  const merged = { ...current, ...data };
  const touched = ["quizQuestion", "quizOptions", "quizAnswer", "quizExplanation"].some(
    (key) => data[key] !== undefined
  );
  if (!touched) return data;

  if (!merged.quizQuestion) {
    return { ...data, quizQuestion: null, quizOptions: [], quizAnswer: null, quizExplanation: null };
  }

  const options = merged.quizOptions ?? [];
  if (options.length < 2) {
    throw badRequest("Для мини-теста нужны хотя бы два варианта ответа");
  }
  if (!Number.isInteger(merged.quizAnswer) || merged.quizAnswer >= options.length) {
    throw badRequest("Укажите номер верного варианта (с нуля)");
  }

  return data;
}

const hideAnswer = ({ quizAnswer, quizExplanation, ...lesson }) => lesson;

export function createLessonService({ db, progress }) {
  async function findCourse(courseId, viewer) {
    const course = await db.course.findUnique({
      where: { id: courseId },
      select: { id: true, isPublished: true }
    });

    if (!course || !(await canViewCourse(db, course, viewer))) {
      throw notFound("Курс не найден");
    }
  }

  async function findOrFail(id) {
    const lesson = await db.lesson.findUnique({
      where: { id },
      include: { course: { select: { id: true, title: true } } }
    });
    if (!lesson) throw notFound(NOT_FOUND);
    return lesson;
  }

  // Доступ к материалам открывает действующая запись из оплаченной заявки.
  async function hasAccess(userId, courseId) {
    const enrollment = await db.enrollment.findFirst({
      where: { userId, courseId, isActive: true, order: { status: "paid" } },
      select: { id: true }
    });
    return enrollment !== null;
  }

  async function findAllowed(id, user) {
    const lesson = await findOrFail(id);

    if (user.role !== "admin" && !(await hasAccess(user.id, lesson.courseId))) {
      throw forbidden("Урок доступен после оплаты заявки на этот курс");
    }

    return lesson;
  }

  return {
    async listByCourse(courseId, viewer) {
      await findCourse(courseId, viewer);

      const lessons = await db.lesson.findMany({
        where: { courseId },
        orderBy: { position: "asc" },
        select: {
          id: true,
          courseId: true,
          title: true,
          position: true,
          durationMinutes: true,
          progress: { where: { userId: viewer?.id ?? 0 }, select: { userId: true } }
        }
      });

      return lessons.map(({ progress: done, ...lesson }) => ({
        ...lesson,
        completed: done.length > 0
      }));
    },

    async getById(id, user) {
      const lesson = await findAllowed(id, user);
      const done = await db.lessonProgress.findUnique({
        where: { userId_lessonId: { userId: user.id, lessonId: id } }
      });

      // Номер верного ответа видит только администратор: иначе тест не имеет смысла.
      const visible = user.role === "admin" ? lesson : hideAnswer(lesson);
      return { ...visible, completed: done !== null };
    },

    // Урок засчитывается после верного ответа на мини-тест (или сразу, если теста нет).
    async answer(id, user, answer) {
      const lesson = await findAllowed(id, user);

      if (lesson.quizQuestion) {
        if (answer === undefined) throw badRequest("Выберите вариант ответа");
        if (answer >= lesson.quizOptions.length) throw badRequest("Такого варианта нет");
        if (answer !== lesson.quizAnswer) return { correct: false };
      }

      const result = await progress.complete(user, lesson);
      return { correct: true, explanation: lesson.quizExplanation, ...result };
    },

    async create(courseId, data) {
      await findCourse(courseId, { role: "admin" });

      try {
        return await db.lesson.create({ data: { ...normalizeQuiz(data), courseId } });
      } catch (error) {
        if (error.code === "P2002") throw conflict(DUPLICATE);
        throw error;
      }
    },

    async update(id, data) {
      const current = await findOrFail(id);

      try {
        return await db.lesson.update({ where: { id }, data: normalizeQuiz(data, current) });
      } catch (error) {
        if (error.code === "P2002") throw conflict(DUPLICATE);
        throw error;
      }
    },

    async remove(id) {
      await findOrFail(id);
      return db.lesson.delete({ where: { id } });
    }
  };
}

export const lessonService = createLessonService({ db: prisma, progress: progressService });
