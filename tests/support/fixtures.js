import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../config/prisma.js";
import { hashPassword } from "../../services/passwordService.js";
import { mailService, outbox } from "../../services/mailService.js";
import { issueAccessToken } from "../../services/tokenService.js";

export const PASSWORD = "Passw0rd123";

// Большие лимиты, чтобы ограничение частоты не мешало остальным проверкам.
export const app = createApp({
  rateLimitMax: 100000,
  authRateLimitMax: 100000,
  codeRateLimitMax: 100000
});
export const api = () => request(app);
export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export async function resetDatabase() {
  // Сначала дожидаемся писем от предыдущего теста, чтобы они не попали в следующий.
  await mailService.flush();
  outbox.length = 0;
  await prisma.$executeRawUnsafe(
    `TRUNCATE users, email_codes, authors, categories, courses, lessons, lesson_progress,
     orders, enrollments, payments RESTART IDENTITY CASCADE`
  );
}

// Все письма, отправленные адресу (с учётом фоновой отправки).
export async function mailsTo(email) {
  await mailService.flush();
  return outbox.filter((message) => message.to === email);
}

export async function lastCode(email) {
  const message = (await mailsTo(email)).findLast((item) => /Код: \d{6}/.test(item.text));
  return message?.text.match(/Код: (\d{6})/)[1];
}

export async function createUser(email, role = "user") {
  const user = await prisma.user.create({
    data: {
      name: email.split("@")[0],
      email,
      role,
      emailVerified: true,
      passwordHash: await hashPassword(PASSWORD)
    }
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

  const author = await prisma.author.create({
    data: { name: "Автор Тестов", headline: "Пишет тесты", bio: "Биография автора для тестов" }
  });
  const courseData = { description: "Описание тестового курса", categoryId: category.id };
  const paid = await prisma.course.create({
    data: {
      ...courseData,
      title: "Платный курс",
      price: 20000,
      authorId: author.id,
      outcomes: ["Проверять API"],
      project: "Итоговый проект",
      lessons: {
        create: [
          {
            title: "Первый урок",
            content: "Секретный текст урока",
            position: 1,
            durationMinutes: 20,
            task: "Секретное задание",
            tip: "Совет",
            quizQuestion: "Сколько будет 2 + 2?",
            quizOptions: ["3", "4", "5"],
            quizAnswer: 1,
            quizExplanation: "Потому что четыре"
          }
        ]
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

  return { admin, student, other, category, author, paid, free, draft, lesson: paid.lessons[0] };
}

export { prisma };
