import { prisma } from "../config/prisma.js";
import { conflict, notFound } from "../errors/AppError.js";

const NOT_FOUND = "Автор не найден";
const DUPLICATE = "Автор с таким именем уже есть";

export function createAuthorService({ db }) {
  const visible = (viewer) => (viewer?.role === "admin" ? {} : { isPublished: true });

  async function ensureExists(id) {
    const author = await db.author.findUnique({ where: { id }, select: { id: true } });
    if (!author) throw notFound(NOT_FOUND);
  }

  const translate = (error) => (error.code === "P2002" ? conflict(DUPLICATE) : error);

  return {
    list(viewer) {
      return db.author.findMany({
        orderBy: { id: "asc" },
        include: { _count: { select: { courses: { where: visible(viewer) } } } }
      });
    },

    async getById(id, viewer) {
      const author = await db.author.findUnique({
        where: { id },
        include: {
          courses: {
            where: visible(viewer),
            orderBy: { title: "asc" },
            select: { id: true, title: true, price: true, level: true, coverUrl: true }
          }
        }
      });

      if (!author) throw notFound(NOT_FOUND);
      return author;
    },

    async create(data) {
      try {
        return await db.author.create({ data });
      } catch (error) {
        throw translate(error);
      }
    },

    async update(id, data) {
      await ensureExists(id);

      try {
        return await db.author.update({ where: { id }, data });
      } catch (error) {
        throw translate(error);
      }
    },

    async remove(id) {
      await ensureExists(id);

      const courses = await db.course.count({ where: { authorId: id } });
      if (courses > 0) throw conflict(`Нельзя удалить автора: у него есть курсы (${courses})`);

      return db.author.delete({ where: { id } });
    }
  };
}

export const authorService = createAuthorService({ db: prisma });
