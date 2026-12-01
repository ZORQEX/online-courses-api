import { prisma } from "../config/prisma.js";
import { conflict, notFound } from "../errors/AppError.js";

const NOT_FOUND = "Категория не найдена";
const DUPLICATE = "Категория с таким названием или slug уже существует";

export function createCategoryService({ db }) {
  // Гостям и студентам считаются и показываются только опубликованные курсы.
  const visible = (viewer) => (viewer?.role === "admin" ? {} : { isPublished: true });

  async function ensureExists(id) {
    const category = await db.category.findUnique({ where: { id }, select: { id: true } });
    if (!category) throw notFound(NOT_FOUND);
  }

  return {
    list(viewer) {
      return db.category.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { courses: { where: visible(viewer) } } } }
      });
    },

    async getById(id, viewer) {
      const category = await db.category.findUnique({
        where: { id },
        include: {
          courses: {
            where: visible(viewer),
            orderBy: { title: "asc" },
            select: { id: true, title: true, price: true, level: true, coverUrl: true }
          }
        }
      });

      if (!category) throw notFound(NOT_FOUND);
      return category;
    },

    async create(data) {
      try {
        return await db.category.create({ data });
      } catch (error) {
        if (error.code === "P2002") throw conflict(DUPLICATE);
        throw error;
      }
    },

    async update(id, data) {
      await ensureExists(id);

      try {
        return await db.category.update({ where: { id }, data });
      } catch (error) {
        if (error.code === "P2002") throw conflict(DUPLICATE);
        throw error;
      }
    },

    async remove(id) {
      await ensureExists(id);

      const courses = await db.course.count({ where: { categoryId: id } });
      if (courses > 0) {
        throw conflict(`Нельзя удалить категорию: в ней есть курсы (${courses})`);
      }

      return db.category.delete({ where: { id } });
    }
  };
}

export const categoryService = createCategoryService({ db: prisma });
