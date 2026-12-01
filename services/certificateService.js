import { prisma } from "../config/prisma.js";
import { notFound } from "../errors/AppError.js";

export function createCertificateService({ db }) {
  return {
    // Публичная проверка подлинности по номеру: без email и других личных данных.
    async getByCode(code) {
      const enrollment = await db.enrollment.findUnique({
        where: { certificateCode: code },
        select: {
          isActive: true,
          completedAt: true,
          certificateCode: true,
          user: { select: { name: true } },
          course: {
            select: {
              id: true,
              title: true,
              author: { select: { name: true, headline: true } },
              lessons: { select: { durationMinutes: true } }
            }
          }
        }
      });

      // После отмены заявки сертификат перестаёт действовать.
      if (!enrollment?.isActive) throw notFound("Сертификат с таким номером не найден");

      const { course } = enrollment;
      return {
        code: enrollment.certificateCode,
        studentName: enrollment.user.name,
        completedAt: enrollment.completedAt,
        course: { id: course.id, title: course.title },
        author: course.author,
        lessons: course.lessons.length,
        minutes: course.lessons.reduce((sum, lesson) => sum + lesson.durationMinutes, 0)
      };
    }
  };
}

export const certificateService = createCertificateService({ db: prisma });
