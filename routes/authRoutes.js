import { Router } from "express";
import * as auth from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import { loginRules, registerRules } from "../validators/authValidators.js";

export function createAuthRoutes(authLimiter) {
  const router = Router();

  router.post("/register", authLimiter, requireJson, validate(registerRules), auth.register);
  router.post("/login", authLimiter, requireJson, validate(loginRules), auth.login);
  router.get("/me", requireAuth, auth.me);

  return router;
}
