import { Router } from "express";
import * as authors from "../controllers/authorController.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import {
  authorIdRules,
  createAuthorRules,
  updateAuthorRules
} from "../validators/authorValidators.js";

const admin = [requireAuth, requireRole("admin")];

export const authorRoutes = Router();

authorRoutes.get("/", optionalAuth, authors.list);
authorRoutes.get("/:id", optionalAuth, validate(authorIdRules), authors.getById);
authorRoutes.post("/", admin, requireJson, validate(createAuthorRules), authors.create);
authorRoutes.patch("/:id", admin, requireJson, validate(updateAuthorRules), authors.update);
authorRoutes.delete("/:id", admin, validate(authorIdRules), authors.remove);
