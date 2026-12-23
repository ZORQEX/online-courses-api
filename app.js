import { resolve } from "node:path";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler, routeNotFound } from "./middleware/errorHandler.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { createApiRouter } from "./routes/index.js";
import { COVER_URL_PREFIX } from "./services/imageService.js";

const FRONTEND_DIR = resolve(import.meta.dirname, "frontend");

export function createApp(options = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxy);

  if (env.nodeEnv !== "test") app.use(requestLogger);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // blob: нужен для предпросмотра обложки перед загрузкой.
          "img-src": ["'self'", "data:", "blob:"],
          // Принудительный переход на HTTPS сломал бы учебный сервер, работающий по HTTP.
          "upgrade-insecure-requests": null
        }
      },
      // HSTS имеет смысл только там, где есть HTTPS (его включает прокси или платформа).
      strictTransportSecurity: env.nodeEnv === "production"
    })
  );

  // Браузер разрешит чтение ответов только перечисленным в CORS_ORIGINS адресам.
  app.use(
    "/api",
    cors({
      origin: env.corsOrigins,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600
    })
  );

  app.use(express.json({ limit: "100kb" }));

  app.use("/api", createApiRouter(options));

  // Обложки можно показывать и клиенту с другого адреса (см. CORS_ORIGINS).
  app.use(
    [COVER_URL_PREFIX, "/images/covers", "/images/authors"],
    helmet.crossOriginResourcePolicy({ policy: "cross-origin" })
  );
  app.use(COVER_URL_PREFIX, express.static(resolve(env.uploadDir), { index: false, dotfiles: "deny" }));
  app.use(express.static(FRONTEND_DIR));

  app.use(routeNotFound);
  app.use(errorHandler);

  return app;
}
