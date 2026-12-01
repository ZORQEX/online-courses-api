import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

// Схема берётся из параметра ?schema= строки подключения (по умолчанию public).
const schema = new URL(env.databaseUrl).searchParams.get("schema") ?? "public";

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.databaseUrl }, { schema })
});
