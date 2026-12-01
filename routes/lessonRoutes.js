import { Router } from "express";
import * as lessons from "../controllers/lessonController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import { lessonIdRules, updateLessonRules } from "../validators/lessonValidators.js";

const admin = [requireAuth, requireRole("admin")];

export const lessonRoutes = Router();

lessonRoutes.get("/:id", requireAuth, validate(lessonIdRules), lessons.getById);
lessonRoutes.patch("/:id", admin, requireJson, validate(updateLessonRules), lessons.update);
lessonRoutes.delete("/:id", admin, validate(lessonIdRules), lessons.remove);
