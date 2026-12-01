// Проверка настроек почты: node scripts/send-test-mail.js адрес@example.com
try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const to = process.argv[2];
if (!to?.includes("@")) {
  console.error("Укажите адрес получателя");
  process.exit(1);
}

const { env } = await import("../config/env.js");
const { mailService } = await import("../services/mailService.js");
const { templates } = await import("../services/mailTemplates.js");

const message = templates.verify({ name: "это проверка настроек" }, "123456");
const sent = await mailService.send({ to, ...message, subject: "Конспект: проверка почты" });

console.log(
  sent
    ? `Письмо отправлено (${env.mail.transport}) на ${to}. Проверьте входящие и «Спам».`
    : "Письмо отправить не удалось — смотрите ошибку выше."
);
process.exit(sent ? 0 : 1);
