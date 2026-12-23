import { Router } from "express";
import * as reviews from "../controllers/reviewController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { reviewIdRules } from "../validators/reviewValidators.js";

export const reviewRoutes = Router();

// Модерация: администратор удаляет любой отзыв. Остальные операции с отзывами вложены в /api/courses/:courseId/reviews.
reviewRoutes.delete("/:id", requireAuth, requireRole("admin"), validate(reviewIdRules), reviews.remove);
