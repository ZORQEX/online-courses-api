import { Router } from "express";
import * as auth from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import {
  emailRules,
  loginRules,
  registerRules,
  resetRules,
  verifyRules
} from "../validators/authValidators.js";

export function createAuthRoutes({ authLimiter, codeLimiter }) {
  const router = Router();
  const handle = (path, limiter, rules, handler) =>
    router.post(path, limiter, requireJson, validate(rules), handler);

  handle("/register", authLimiter, registerRules, auth.register);
  handle("/login", authLimiter, loginRules, auth.login);
  handle("/verify", codeLimiter, verifyRules, auth.verify);
  handle("/resend", codeLimiter, emailRules, auth.resend);
  handle("/password/forgot", codeLimiter, emailRules, auth.forgotPassword);
  handle("/password/reset", codeLimiter, resetRules, auth.resetPassword);
  router.get("/me", requireAuth, auth.me);

  return router;
}
