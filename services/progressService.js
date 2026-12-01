import { prisma } from "../config/prisma.js";
import { generateCertificateCode } from "../utils/codes.js";
import { mailService } from "./mailService.js";
import { templates } from "./mailTemplates.js";

export const toProgress = (completed, total) => ({
  completed,
  total,
  percent: total === 0 ? 0 : Math.round((completed / total) * 100)
});

export function createProgressService({ db, mailer }) {
  // Сертификат выдаётся один раз — действующей оплаченной записи.
  async function issueCertificate(user, courseId) {
    const enrollment = await db.enrollment.findFirst({
      where: { userId: user.id, courseId, isActive: true, order: { status: "paid" } },
      include: { course: { select: { title: true } } }
    });
    if (!enrollment) return null;
    if (enrollment.certificateCode) return enrollment.certificateCode;

    const code = generateCertificateCode();
    const { count } = await db.enrollment.updateMany({
      where: { id: enrollment.id, completedAt: null },
      data: { completedAt: new Date(), certificateCode: code }
    });
    if (count === 0) return null;

    mailer.sendLater(() =>
      mailer.send({
        to: user.email,
        ...templates.certificate({ user, courseTitle: enrollment.course.title, code })
      })
    );
    return code;
  }

  return {
    async complete(user, lesson) {
      const key = { userId: user.id, lessonId: lesson.id };
      await db.lessonProgress.upsert({
        where: { userId_lessonId: key },
        create: key,
        update: {}
      });

      const [total, completed] = await Promise.all([
        db.lesson.count({ where: { courseId: lesson.courseId } }),
        db.lessonProgress.count({
          where: { userId: user.id, lesson: { courseId: lesson.courseId } }
        })
      ]);

      const certificateCode =
        total > 0 && completed >= total ? await issueCertificate(user, lesson.courseId) : null;

      return { progress: toProgress(completed, total), certificateCode };
    }
  };
}

export const progressService = createProgressService({ db: prisma, mailer: mailService });
