import { Router } from "express";
import { health } from "../controllers/healthController.js";
import { createApiLimiter, createAuthLimiter } from "../middleware/rateLimit.js";
import { createAuthRoutes } from "./authRoutes.js";
import { categoryRoutes } from "./categoryRoutes.js";
import { courseRoutes } from "./courseRoutes.js";
import { enrollmentRoutes } from "./enrollmentRoutes.js";
import { lessonRoutes } from "./lessonRoutes.js";
import { orderRoutes } from "./orderRoutes.js";

export function createApiRouter({ rateLimitMax, authRateLimitMax } = {}) {
  const router = Router();

  // Проверка состояния не ограничивается: её вызывают мониторинг и скрипты деплоя.
  router.get("/health", health);

  router.use(createApiLimiter(rateLimitMax));

  router.get("/", (req, res) => {
    res.json({
      data: {
        name: "Online Courses API",
        resources: [
          "/api/auth",
          "/api/categories",
          "/api/courses",
          "/api/lessons",
          "/api/orders",
          "/api/enrollments",
          "/api/health"
        ]
      }
    });
  });

  router.use("/auth", createAuthRoutes(createAuthLimiter(authRateLimitMax)));
  router.use("/categories", categoryRoutes);
  router.use("/courses", courseRoutes);
  router.use("/lessons", lessonRoutes);
  router.use("/orders", orderRoutes);
  router.use("/enrollments", enrollmentRoutes);

  return router;
}
