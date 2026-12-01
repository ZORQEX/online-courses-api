import { readFileSync } from "node:fs";
import { prisma } from "../config/prisma.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

export function createHealthService({ db }) {
  return {
    async check() {
      let database = "up";

      try {
        await db.$queryRaw`SELECT 1`;
      } catch (error) {
        console.error("Проверка базы данных не пройдена:", error.message);
        database = "down";
      }

      return {
        status: database === "up" ? "ok" : "error",
        database,
        version,
        uptimeSeconds: Math.round(process.uptime())
      };
    }
  };
}

export const healthService = createHealthService({ db: prisma });
