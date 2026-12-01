import { Router } from "express";
import * as categories from "../controllers/categoryController.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import {
  categoryIdRules,
  createCategoryRules,
  updateCategoryRules
} from "../validators/categoryValidators.js";

const admin = [requireAuth, requireRole("admin")];

export const categoryRoutes = Router();

categoryRoutes.get("/", optionalAuth, categories.list);
categoryRoutes.get("/:id", optionalAuth, validate(categoryIdRules), categories.getById);
categoryRoutes.post("/", admin, requireJson, validate(createCategoryRules), categories.create);
categoryRoutes.patch("/:id", admin, requireJson, validate(updateCategoryRules), categories.update);
categoryRoutes.delete("/:id", admin, validate(categoryIdRules), categories.remove);
