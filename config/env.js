// Все настройки читаются из переменных окружения и проверяются при запуске.
const ALLOWED_NODE_ENVS = ["development", "test", "production"];

const nodeEnv = process.env.NODE_ENV ?? "development";

if (!ALLOWED_NODE_ENVS.includes(nodeEnv)) {
  throw new Error(`NODE_ENV должен быть одним из: ${ALLOWED_NODE_ENVS.join(", ")}`);
}

// Локально переменные берутся из .env. В тестах их задаёт npm test, на сервере — systemd или Render.
if (nodeEnv === "development") {
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function required(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Не задана обязательная переменная окружения ${name}`);
  }

  return value;
}

function integer(name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const value = Number(process.env[name] || fallback);

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} должна быть целым числом от ${min} до ${max}`);
  }

  return value;
}

const jwtSecret = required("JWT_SECRET");

if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET должен быть не короче 32 символов");
}

const corsOrigins = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (corsOrigins.includes("*")) {
  throw new Error("CORS_ORIGINS: перечислите адреса явно, символ * не допускается");
}

// smtp — настоящая отправка; file — письма в storage/outbox (локально);
// memory — только для тестов.
const mailTransports = ["smtp", "file", "memory"];
const mailTransport =
  process.env.MAIL_TRANSPORT || (process.env.SMTP_HOST ? "smtp" : nodeEnv === "test" ? "memory" : "file");

if (!mailTransports.includes(mailTransport)) {
  throw new Error(`MAIL_TRANSPORT должен быть одним из: ${mailTransports.join(", ")}`);
}

const port = integer("PORT", 3000, { min: 1, max: 65535 });
const smtpPort = integer("SMTP_PORT", 587, { min: 1, max: 65535 });

const mail = Object.freeze({
  transport: mailTransport,
  host: mailTransport === "smtp" ? required("SMTP_HOST") : "",
  port: smtpPort,
  // Порт 465 использует TLS с самого начала соединения, 587 переходит на TLS командой STARTTLS.
  secure: smtpPort === 465,
  user: process.env.SMTP_USER || "",
  password: process.env.SMTP_PASSWORD || "",
  from: process.env.MAIL_FROM || process.env.SMTP_USER || "Конспект <no-reply@localhost>",
  outboxDir: process.env.MAIL_OUTBOX_DIR || "storage/outbox",
  // Адрес локального просмотрщика писем (npm run mailbox). Показывается клиенту только локально.
  previewUrl:
    mailTransport === "file" && nodeEnv === "development" ? process.env.MAIL_PREVIEW_URL || "" : ""
});

export const env = Object.freeze({
  nodeEnv,
  port,
  mail,
  appUrl: (process.env.APP_URL || `http://localhost:${port}`).replace(/\/$/, ""),
  host: process.env.HOST || "0.0.0.0",
  databaseUrl: required("DATABASE_URL"),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1h",
  jwtIssuer: "online-courses",
  jwtAudience: "online-courses-api",
  corsOrigins,
  // Число доверенных прокси перед приложением (Nginx или балансировщик Render).
  trustProxy: integer("TRUST_PROXY", 0, { max: 5 }),
  uploadDir: process.env.UPLOAD_DIR || "storage/covers",
  rateLimitMax: integer("RATE_LIMIT_MAX", 300, { min: 1 }),
  authRateLimitMax: integer("AUTH_RATE_LIMIT_MAX", 10, { min: 1 }),
  codeRateLimitMax: integer("CODE_RATE_LIMIT_MAX", 30, { min: 1 })
});
