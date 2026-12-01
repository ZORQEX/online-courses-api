// Один раз перед интеграционными тестами применяет миграции к тестовой базе.
import { execFileSync } from "node:child_process";
import { requireTestDatabase } from "./requireTestDatabase.js";

export default function prepareTestDatabase() {
  requireTestDatabase();
  execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "pipe" });
}
