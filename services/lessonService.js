import { prisma } from "../config/prisma.js";
import { conflict, forbidden, notFound } from "../errors/AppError.js";
import { canViewCourse } from "./courseAccess.js";

const NOT_FOUND = "Урок не найден";
const DUPLICATE = "В этом курсе уже есть урок с таким номером";

const outline = { id: true, courseId: true, title: true, position: true, durationMinutes: true };

export function createLessonService({ db }) {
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

  return {
    async listByCourse(courseId, viewer) {
      await findCourse(courseId, viewer);

      return db.lesson.findMany({
        where: { courseId },
        orderBy: { position: "asc" },
        select: outline
      });
    },

    async getById(id, user) {
      const lesson = await findOrFail(id);

      if (user.role !== "admin" && !(await hasAccess(user.id, lesson.courseId))) {
        throw forbidden("Урок доступен после оплаты заявки на этот курс");
      }

      return lesson;
    },

    async create(courseId, data) {
      await findCourse(courseId, { role: "admin" });

      try {
        return await db.lesson.create({ data: { ...data, courseId } });
      } catch (error) {
        if (error.code === "P2002") throw conflict(DUPLICATE);
        throw error;
      }
    },

    async update(id, data) {
      await findOrFail(id);

      try {
        return await db.lesson.update({ where: { id }, data });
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

export const lessonService = createLessonService({ db: prisma });
