// Заполняет базу тестовыми данными. Повторный запуск ничего не дублирует
// и не перезаписывает изменения администратора.
try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const { prisma } = await import("../config/prisma.js");
const { hashPassword } = await import("../services/passwordService.js");
const { generateCertificateCode } = await import("../utils/codes.js");
const { authors, categories, courses, demoProgress, demoReviewers, demoReviews } = await import("./seedData.js");
const { recalculateRating } = await import("../services/reviewService.js");

function seedPassword(name) {
  const value = process.env[name];
  if (!value || value.length < 8 || value.startsWith("CHANGE_ME")) {
    throw new Error(`Задайте ${name} в .env (минимум 8 символов, не значение из примера)`);
  }
  return value;
}

async function seedUsers() {
  const adminPassword = seedPassword("SEED_ADMIN_PASSWORD");
  const studentPassword = seedPassword("SEED_USER_PASSWORD");

  const users = [
    { email: "admin@example.com", name: "Администратор", role: "admin", password: adminPassword },
    { email: "student@example.com", name: "Алия Сериккызы", role: "user", password: studentPassword },
    { email: "student2@example.com", name: "Данияр Ахметов", role: "user", password: studentPassword }
  ];

  const saved = {};
  for (const { password, ...user } of users) {
    saved[user.email] = await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      // Тестовые адреса не получают писем, поэтому подтверждены сразу.
      create: { ...user, emailVerified: true, passwordHash: await hashPassword(password) }
    });
  }
  return saved;
}

async function seedAuthors() {
  const ids = {};
  for (const { key, ...author } of authors) {
    const saved = await prisma.author.upsert({
      where: { name: author.name },
      update: {},
      create: { ...author, avatarUrl: `/images/authors/${key}.svg` }
    });
    ids[key] = saved.id;
  }
  return ids;
}

const courseExtras = ({ outcomes, project }) => ({ outcomes, project });

async function createContent(authorIds) {
  const categoryIds = {};
  for (const category of categories) {
    const saved = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: category
    });
    categoryIds[category.slug] = saved.id;
  }

  const byCover = {};
  for (const { category, author, cover, lessons, ...course } of courses) {
    byCover[cover] = await prisma.course.create({
      data: {
        ...course,
        categoryId: categoryIds[category],
        authorId: authorIds[author],
        coverUrl: `/images/covers/${cover}.svg`,
        lessons: { create: lessons.map((item, index) => ({ ...item, position: index + 1 })) }
      },
      include: { lessons: { orderBy: { position: "asc" } } }
    });
  }
  return byCover;
}

// База от прошлой версии: добавляются авторы, задания и тесты только туда, где их ещё нет.
async function enrichContent(authorIds) {
  let updated = 0;

  for (const course of courses) {
    const existing = await prisma.course.findUnique({
      where: { title: course.title },
      include: { lessons: true }
    });
    if (!existing) continue;

    if (existing.authorId === null && existing.project === null) {
      await prisma.course.update({
        where: { id: existing.id },
        data: { authorId: authorIds[course.author], ...courseExtras(course) }
      });
      updated += 1;
    }

    for (const [index, lesson] of course.lessons.entries()) {
      const found = existing.lessons.find(
        (item) => item.position === index + 1 && item.title === lesson.title
      );
      if (found && found.task === null && found.quizQuestion === null) {
        await prisma.lesson.update({ where: { id: found.id }, data: lesson });
      }
    }
  }

  console.log(`Курсы уже есть: дополнено авторским содержимым ${updated}`);
}

async function createDemoActivity(users, byCover) {
  const student = users["student@example.com"];
  const student2 = users["student2@example.com"];
  const orders = [
    { user: student, status: "paid", covers: ["rest-api", "html-css"] },
    { user: student, status: "new", covers: ["postgresql"] },
    { user: student2, status: "paid", covers: ["javascript"] }
  ];

  for (const { user, status, covers } of orders) {
    const items = covers.map((cover) => byCover[cover]);
    const total = items.reduce((sum, course) => sum + course.price, 0);

    const order = await prisma.order.create({
      data: {
        userId: user.id,
        status,
        total,
        enrollments: {
          create: items.map((course) => ({
            userId: user.id,
            courseId: course.id,
            price: course.price
          }))
        }
      }
    });

    if (status === "paid") {
      await prisma.payment.create({
        data: {
          orderId: order.id,
          amount: total,
          status: "succeeded",
          cardBrand: "Visa",
          cardLast4: "4242",
          paidAt: new Date(),
          receiptNumber: `KS-DEMO-${String(order.id).padStart(5, "0")}`
        }
      });
    }
  }

  for (const { email, cover, lessons } of demoProgress) {
    const course = byCover[cover];
    const user = users[email];

    await prisma.lessonProgress.createMany({
      data: course.lessons.slice(0, lessons).map((lesson) => ({ userId: user.id, lessonId: lesson.id }))
    });

    if (lessons >= course.lessons.length) {
      await prisma.enrollment.updateMany({
        where: { userId: user.id, courseId: course.id },
        data: { completedAt: new Date(), certificateCode: generateCertificateCode() }
      });
    }
  }
}

// Демо-отзывы: студент записывается на курс (если ещё не записан) и оставляет оценку.
// Уже существующие отзывы не меняются, поэтому правки пользователей сохраняются.
async function seedDemoReviews(users) {
  const password = seedPassword("SEED_USER_PASSWORD");
  for (const reviewer of demoReviewers) {
    users[reviewer.email] = await prisma.user.upsert({
      where: { email: reviewer.email },
      update: {},
      create: { ...reviewer, role: "user", emailVerified: true, passwordHash: await hashPassword(password) }
    });
  }

  const touched = new Set();
  for (const { cover, email, rating, comment } of demoReviews) {
    const title = courses.find((course) => course.cover === cover)?.title;
    const course = title && (await prisma.course.findUnique({ where: { title } }));
    const user = users[email];
    if (!course || !user) continue;

    const enrolled = await prisma.enrollment.findFirst({
      where: { userId: user.id, courseId: course.id, isActive: true },
      select: { id: true }
    });
    if (!enrolled) {
      const order = await prisma.order.create({
        data: {
          userId: user.id,
          status: "paid",
          total: course.price,
          enrollments: { create: [{ userId: user.id, courseId: course.id, price: course.price }] }
        }
      });
      if (course.price > 0) {
        await prisma.payment.create({
          data: {
            orderId: order.id,
            amount: course.price,
            status: "succeeded",
            cardBrand: "Visa",
            cardLast4: "4242",
            paidAt: new Date(),
            receiptNumber: `KS-DEMO-${String(order.id).padStart(5, "0")}`
          }
        });
      }
    }

    await prisma.review.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      update: {},
      create: { userId: user.id, courseId: course.id, rating, comment }
    });
    touched.add(course.id);
  }

  for (const courseId of touched) await recalculateRating(prisma, courseId);
}

try {
  const users = await seedUsers();
  const authorIds = await seedAuthors();

  if ((await prisma.course.count()) === 0) {
    await createDemoActivity(users, await createContent(authorIds));
  } else {
    await enrichContent(authorIds);
  }
  await seedDemoReviews(users);

  const [userCount, authorCount, courseCount, lessonCount, orderCount, reviewCount] = await Promise.all([
    prisma.user.count(),
    prisma.author.count(),
    prisma.course.count(),
    prisma.lesson.count(),
    prisma.order.count(),
    prisma.review.count()
  ]);
  console.log(
    `Seed готов: пользователей ${userCount}, авторов ${authorCount}, курсов ${courseCount}, уроков ${lessonCount}, заявок ${orderCount}, отзывов ${reviewCount}`
  );
} finally {
  await prisma.$disconnect();
}
