import { prisma } from "../config/prisma.js";
import { notFound } from "../errors/AppError.js";
import { publicUserSelect } from "../utils/serialize.js";

export function createEnrollmentService({ db }) {
  return {
    // «Мои курсы»: действующие записи вместе с курсом и состоянием оплаты.
    listOwn(userId) {
      return db.enrollment.findMany({
        where: { userId, isActive: true },
        orderBy: { id: "desc" },
        select: {
          id: true,
          createdAt: true,
          order: { select: { id: true, status: true } },
          course: {
            select: {
              id: true,
              title: true,
              level: true,
              coverUrl: true,
              _count: { select: { lessons: true } }
            }
          }
        }
      });
    },

    // Список студентов курса — только для администратора.
    async listStudents(courseId) {
      const course = await db.course.findUnique({
        where: { id: courseId },
        select: {
          id: true,
          title: true,
          enrollments: {
            where: { isActive: true },
            orderBy: { id: "asc" },
            select: {
              id: true,
              createdAt: true,
              order: { select: { id: true, status: true } },
              user: { select: publicUserSelect }
            }
          }
        }
      });

      if (!course) throw notFound("Курс не найден");
      return course;
    }
  };
}

export const enrollmentService = createEnrollmentService({ db: prisma });
