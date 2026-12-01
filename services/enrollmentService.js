import { prisma } from "../config/prisma.js";
import { notFound } from "../errors/AppError.js";
import { publicUserSelect } from "../utils/serialize.js";
import { toProgress } from "./progressService.js";

export function createEnrollmentService({ db }) {
  return {
    // «Мои курсы»: действующие записи вместе с курсом, оплатой и прогрессом.
    async listOwn(userId) {
      const enrollments = await db.enrollment.findMany({
        where: { userId, isActive: true },
        orderBy: { id: "desc" },
        select: {
          id: true,
          createdAt: true,
          completedAt: true,
          certificateCode: true,
          order: { select: { id: true, status: true } },
          course: {
            select: {
              id: true,
              title: true,
              level: true,
              coverUrl: true,
              author: { select: { id: true, name: true, avatarUrl: true } },
              lessons: {
                orderBy: { position: "asc" },
                select: { id: true, progress: { where: { userId }, select: { userId: true } } }
              }
            }
          }
        }
      });

      return enrollments.map(({ course: { lessons, ...course }, ...enrollment }) => {
        const completed = lessons.filter((lesson) => lesson.progress.length > 0).length;
        const next = lessons.find((lesson) => lesson.progress.length === 0) ?? lessons[0];

        return {
          ...enrollment,
          course,
          progress: toProgress(completed, lessons.length),
          nextLessonId: next?.id ?? null
        };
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
              completedAt: true,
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
