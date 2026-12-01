import { prisma } from "../config/prisma.js";
import { badRequest, conflict, notFound } from "../errors/AppError.js";
import { canViewCourse } from "./courseAccess.js";
import { imageService } from "./imageService.js";

const NOT_FOUND = "Курс не найден";
const DUPLICATE = "Курс с таким названием уже существует";

const listInclude = {
  category: { select: { id: true, name: true, slug: true } },
  _count: { select: { lessons: true } }
};

// Содержимое уроков в карточке курса не отдаётся — только программа.
const cardInclude = {
  category: { select: { id: true, name: true, slug: true } },
  lessons: {
    orderBy: { position: "asc" },
    select: { id: true, title: true, position: true, durationMinutes: true }
  }
};

const SORT_ORDERS = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  title: [{ title: "asc" }],
  price_asc: [{ price: "asc" }, { id: "asc" }],
  price_desc: [{ price: "desc" }, { id: "asc" }]
};

export function buildCourseFilter(query, viewer) {
  const where = {};

  if (viewer?.role !== "admin") where.isPublished = true;
  if (query.categoryId !== undefined) where.categoryId = query.categoryId;
  if (query.level !== undefined) where.level = query.level;

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: "insensitive" } },
      { description: { contains: query.search, mode: "insensitive" } }
    ];
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {};
    if (query.minPrice !== undefined) where.price.gte = query.minPrice;
    if (query.maxPrice !== undefined) where.price.lte = query.maxPrice;
  }

  return where;
}

export function createCourseService({ db, images }) {
  async function findOrFail(id) {
    const course = await db.course.findUnique({ where: { id } });
    if (!course) throw notFound(NOT_FOUND);
    return course;
  }

  async function ensureCategory(categoryId) {
    const category = await db.category.findUnique({
      where: { id: categoryId },
      select: { id: true }
    });
    if (!category) throw badRequest(`Категория ${categoryId} не существует`);
  }

  function translate(error) {
    if (error.code === "P2002") return conflict(DUPLICATE);
    return error;
  }

  return {
    async list(query, viewer) {
      const { page = 1, limit = 9, sort = "newest" } = query;
      const where = buildCourseFilter(query, viewer);

      const [courses, total] = await Promise.all([
        db.course.findMany({
          where,
          include: listInclude,
          orderBy: SORT_ORDERS[sort],
          skip: (page - 1) * limit,
          take: limit
        }),
        db.course.count({ where })
      ]);

      return {
        courses,
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
      };
    },

    async getById(id, viewer) {
      const course = await db.course.findUnique({ where: { id }, include: cardInclude });

      // Скрытый курс для посторонних выглядит как несуществующий.
      if (!course || !(await canViewCourse(db, course, viewer))) {
        throw notFound(NOT_FOUND);
      }

      return course;
    },

    async create(data) {
      await ensureCategory(data.categoryId);

      try {
        return await db.course.create({ data, include: cardInclude });
      } catch (error) {
        throw translate(error);
      }
    },

    async update(id, data) {
      await findOrFail(id);
      if (data.categoryId !== undefined) await ensureCategory(data.categoryId);

      try {
        return await db.course.update({ where: { id }, data, include: cardInclude });
      } catch (error) {
        throw translate(error);
      }
    },

    async remove(id) {
      const course = await findOrFail(id);
      const enrollments = await db.enrollment.count({ where: { courseId: id } });

      if (enrollments > 0) {
        throw conflict("На курс есть записи студентов: снимите его с публикации вместо удаления");
      }

      const deleted = await db.course.delete({ where: { id } });
      await images.removeCover(course.coverUrl);

      return deleted;
    },

    async setCover(id, buffer) {
      const course = await findOrFail(id);
      const coverUrl = await images.saveCover(buffer);

      let updated;
      try {
        updated = await db.course.update({
          where: { id },
          data: { coverUrl },
          include: cardInclude
        });
      } catch (error) {
        await images.removeCover(coverUrl);
        throw error;
      }

      await images.removeCover(course.coverUrl);
      return updated;
    }
  };
}

export const courseService = createCourseService({ db: prisma, images: imageService });
