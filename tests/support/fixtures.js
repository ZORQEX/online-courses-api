import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../config/prisma.js";
import { hashPassword } from "../../services/passwordService.js";
import { issueAccessToken } from "../../services/tokenService.js";

export const PASSWORD = "Passw0rd123";

// Большие лимиты, чтобы ограничение частоты не мешало остальным проверкам.
export const app = createApp({ rateLimitMax: 100000, authRateLimitMax: 100000 });
export const api = () => request(app);
export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    "TRUNCATE users, categories, courses, lessons, orders, enrollments RESTART IDENTITY CASCADE"
  );
}

export async function createUser(email, role = "user") {
  const user = await prisma.user.create({
    data: { name: email.split("@")[0], email, role, passwordHash: await hashPassword(PASSWORD) }
  });
  return { ...user, token: issueAccessToken(user) };
}

// Небольшой набор данных, одинаковый перед каждым тестом.
export async function seedBasics() {
  await resetDatabase();

  const admin = await createUser("admin@test.kz", "admin");
  const student = await createUser("student@test.kz");
  const other = await createUser("other@test.kz");
  const category = await prisma.category.create({ data: { name: "Веб", slug: "web" } });

  const courseData = { description: "Описание тестового курса", categoryId: category.id };
  const paid = await prisma.course.create({
    data: {
      ...courseData,
      title: "Платный курс",
      price: 20000,
      lessons: {
        create: [{ title: "Первый урок", content: "Секретный текст урока", position: 1, durationMinutes: 20 }]
      }
    },
    include: { lessons: true }
  });
  const free = await prisma.course.create({
    data: { ...courseData, title: "Бесплатный курс", price: 0, level: "intermediate" }
  });
  const draft = await prisma.course.create({
    data: { ...courseData, title: "Черновик курса", price: 5000, isPublished: false }
  });

  return { admin, student, other, category, paid, free, draft, lesson: paid.lessons[0] };
}

export { prisma };
