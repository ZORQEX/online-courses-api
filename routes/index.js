import { Router } from "express";
import { config } from "../controllers/configController.js";
import { health } from "../controllers/healthController.js";
import {
  createApiLimiter,
  createAuthLimiter,
  createCodeLimiter
} from "../middleware/rateLimit.js";
import { createAuthRoutes } from "./authRoutes.js";
import { authorRoutes } from "./authorRoutes.js";
import { categoryRoutes } from "./categoryRoutes.js";
import { certificateRoutes } from "./certificateRoutes.js";
import { courseRoutes } from "./courseRoutes.js";
import { enrollmentRoutes } from "./enrollmentRoutes.js";
import { lessonRoutes } from "./lessonRoutes.js";
import { createOrderRoutes } from "./orderRoutes.js";
import { createPaymentRoutes } from "./paymentRoutes.js";
import { reviewRoutes } from "./reviewRoutes.js";

export function createApiRouter({ rateLimitMax, authRateLimitMax, codeRateLimitMax } = {}) {
  const router = Router();
  const authLimiter = createAuthLimiter(authRateLimitMax);
  const codeLimiter = createCodeLimiter(codeRateLimitMax);

  // Проверка состояния не ограничивается: её вызывают мониторинг и скрипты деплоя.
  router.get("/health", health);

  router.use(createApiLimiter(rateLimitMax));

  router.get("/", (req, res) => {
    res.json({
      data: {
        name: "Online Courses API",
        resources: [
          "/api/auth",
          "/api/authors",
          "/api/categories",
          "/api/courses",
          "/api/lessons",
          "/api/orders",
          "/api/enrollments",
          "/api/payments",
          "/api/certificates",
          "/api/reviews",
          "/api/config",
          "/api/health"
        ]
      }
    });
  });

  router.get("/config", config);
  router.use("/auth", createAuthRoutes({ authLimiter, codeLimiter }));
  router.use("/authors", authorRoutes);
  router.use("/categories", categoryRoutes);
  router.use("/courses", courseRoutes);
  router.use("/lessons", lessonRoutes);
  router.use("/orders", createOrderRoutes(codeLimiter));
  router.use("/payments", createPaymentRoutes(codeLimiter));
  router.use("/certificates", certificateRoutes);
  router.use("/reviews", reviewRoutes);
  router.use("/enrollments", enrollmentRoutes);

  return router;
}
