import { prisma } from "../config/prisma.js";
import { forbidden, notFound } from "../errors/AppError.js";
import { canViewCourse } from "./courseAccess.js";

const COURSE_NOT_FOUND = "Курс не найден";
const REVIEW_NOT_FOUND = "Отзыв не найден";
const NOT_ENROLLED = "Оставить отзыв можно после записи на курс";

const reviewSelect = {
  id: true,
  rating: true,
  comment: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, name: true } }
};

// Средняя оценка хранится с двумя знаками: 4.67, а не 4.666666…
export const roundRating = (value) => Math.round(value * 100) / 100;

// Сколько отзывов у каждой оценки: {5: n, 4: n, …}. Оценки без голосов дают 0.
export function buildDistribution(groups) {
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const { rating, _count } of groups) distribution[rating] = _count;
  return distribution;
}

// Пересчитывает среднюю оценку и число отзывов курса. Вызывается внутри транзакции после любой записи.
export async function recalculateRating(db, courseId) {
  const { _avg, _count } = await db.review.aggregate({
    where: { courseId },
    _avg: { rating: true },
    _count: { _all: true }
  });
  const ratingCount = _count._all;
  const ratingAvg = ratingCount === 0 ? 0 : roundRating(_avg.rating);

  await db.course.update({ where: { id: courseId }, data: { ratingAvg, ratingCount } });
  return { ratingAvg, ratingCount };
}

const present = ({ user, ...review }, viewer) => ({
  ...review,
  author: { name: user.name },
  own: viewer?.id === user.id
});

export function createReviewService({ db }) {
  // Отзывы видны там же, где виден курс: скрытый курс для посторонних не существует.
  async function visibleCourse(courseId, viewer) {
    const course = await db.course.findUnique({ where: { id: courseId } });
    if (!course || !(await canViewCourse(db, course, viewer))) throw notFound(COURSE_NOT_FOUND);
    return course;
  }

  async function isEnrolled(userId, courseId) {
    const enrollment = await db.enrollment.findFirst({
      where: { userId, courseId, isActive: true },
      select: { id: true }
    });
    return enrollment !== null;
  }

  // Две одновременные записи отзывов одного курса пересчитываются по очереди: строка курса блокируется до конца транзакции.
  const inCourseTransaction = (courseId, work) =>
    db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM courses WHERE id = ${courseId} FOR UPDATE`;
      return work(tx);
    });

  return {
    async list(courseId, { page = 1, limit = 5 }, viewer) {
      const course = await visibleCourse(courseId, viewer);
      const where = { courseId };

      const [reviews, total, groups] = await Promise.all([
        db.review.findMany({
          where,
          select: reviewSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit
        }),
        db.review.count({ where }),
        db.review.groupBy({ by: ["rating"], where, _count: true })
      ]);

      return {
        reviews: reviews.map((review) => present(review, viewer)),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          average: course.ratingAvg,
          count: course.ratingCount,
          distribution: buildDistribution(groups)
        }
      };
    },

    // Свой отзыв и право его оставить: форма в клиенте показывается только записанным студентам.
    async getOwn(courseId, viewer) {
      await visibleCourse(courseId, viewer);
      const [review, canReview] = await Promise.all([
        db.review.findUnique({
          where: { userId_courseId: { userId: viewer.id, courseId } },
          select: reviewSelect
        }),
        isEnrolled(viewer.id, courseId)
      ]);
      return { review: review ? present(review, viewer) : null, canReview };
    },

    async saveOwn(courseId, viewer, { rating, comment }) {
      await visibleCourse(courseId, viewer);
      if (!(await isEnrolled(viewer.id, courseId))) throw forbidden(NOT_ENROLLED);

      const where = { userId_courseId: { userId: viewer.id, courseId } };
      const existing = await db.review.findUnique({ where, select: { id: true } });
      const note = comment?.trim() ? comment.trim() : null;

      const saved = await inCourseTransaction(courseId, async (tx) => {
        const review = await tx.review.upsert({
          where,
          update: { rating, comment: note },
          create: { userId: viewer.id, courseId, rating, comment: note },
          select: reviewSelect
        });
        await recalculateRating(tx, courseId);
        return review;
      });

      return { review: present(saved, viewer), created: existing === null };
    },

    async removeOwn(courseId, viewer) {
      await visibleCourse(courseId, viewer);

      return inCourseTransaction(courseId, async (tx) => {
        const { count } = await tx.review.deleteMany({ where: { userId: viewer.id, courseId } });
        if (count === 0) throw notFound(REVIEW_NOT_FOUND);
        await recalculateRating(tx, courseId);
        return { courseId, deleted: true };
      });
    },

    // Администратор убирает отзыв любого студента (оскорбления, спам).
    async removeById(id) {
      const review = await db.review.findUnique({ where: { id }, select: { id: true, courseId: true } });
      if (!review) throw notFound(REVIEW_NOT_FOUND);

      return inCourseTransaction(review.courseId, async (tx) => {
        const { count } = await tx.review.deleteMany({ where: { id } });
        if (count === 0) throw notFound(REVIEW_NOT_FOUND);
        await recalculateRating(tx, review.courseId);
        return { id, courseId: review.courseId, deleted: true };
      });
    }
  };
}

export const reviewService = createReviewService({ db: prisma });
