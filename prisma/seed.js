// Заполняет базу тестовыми данными. Повторный запуск ничего не дублирует.
try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const { prisma } = await import("../config/prisma.js");
const { hashPassword } = await import("../services/passwordService.js");
const { categories, courses } = await import("./seedData.js");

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
      create: { ...user, passwordHash: await hashPassword(password) }
    });
  }
  return saved;
}

async function seedContent(users) {
  // Если курсы уже есть, правки администратора не перезаписываются.
  if ((await prisma.course.count()) > 0) {
    console.log("Курсы уже есть — наполнение пропущено");
    return;
  }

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
  for (const { category, cover, lessons, ...course } of courses) {
    byCover[cover] = await prisma.course.create({
      data: {
        ...course,
        categoryId: categoryIds[category],
        coverUrl: `/images/covers/${cover}.svg`,
        lessons: { create: lessons.map((item, index) => ({ ...item, position: index + 1 })) }
      }
    });
  }

  const student = users["student@example.com"];
  const student2 = users["student2@example.com"];
  const orders = [
    { user: student, status: "paid", covers: ["rest-api", "html-css"] },
    { user: student, status: "new", covers: ["postgresql"] },
    { user: student2, status: "paid", covers: ["javascript"] }
  ];

  for (const { user, status, covers } of orders) {
    const items = covers.map((cover) => byCover[cover]);
    await prisma.order.create({
      data: {
        userId: user.id,
        status,
        total: items.reduce((sum, course) => sum + course.price, 0),
        enrollments: {
          create: items.map((course) => ({
            userId: user.id,
            courseId: course.id,
            price: course.price
          }))
        }
      }
    });
  }
}

try {
  const users = await seedUsers();
  await seedContent(users);

  const [userCount, categoryCount, courseCount, lessonCount, orderCount] = await Promise.all([
    prisma.user.count(),
    prisma.category.count(),
    prisma.course.count(),
    prisma.lesson.count(),
    prisma.order.count()
  ]);
  console.log(
    `Seed готов: пользователей ${userCount}, категорий ${categoryCount}, курсов ${courseCount}, уроков ${lessonCount}, заявок ${orderCount}`
  );
} finally {
  await prisma.$disconnect();
}
