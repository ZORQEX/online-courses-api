import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";

const server = createApp().listen(env.port, env.host, (error) => {
  if (error) {
    console.error("Не удалось запустить сервер:", error.message);
    process.exit(1);
  }

  console.log(`Server is running on http://${env.host}:${env.port} (${env.nodeEnv})`);

  if (env.nodeEnv === "production" && env.mail.transport !== "smtp") {
    console.warn(
      "Внимание: SMTP не настроен (SMTP_HOST). Письма пишутся в файлы, коды пользователям не придут."
    );
  }
});

let stopping = false;

// Корректная остановка: systemd и Render присылают SIGTERM при перезапуске.
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal}: завершаю работу`);

  setTimeout(() => process.exit(1), 10_000).unref();

  server.close(async () => {
    await prisma.$disconnect();
    console.log("Сервер остановлен");
  });
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
