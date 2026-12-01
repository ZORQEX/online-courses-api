// Конфигурация Prisma CLI. Локально строка подключения берётся из .env,
// на сервере, в CI и на Render — из переменных окружения.
import { defineConfig } from "prisma/config";

try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.js"
  },
  datasource: {
    // prisma generate не подключается к базе, поэтому пустое значение для него допустимо.
    url: process.env.DATABASE_URL ?? ""
  }
});
