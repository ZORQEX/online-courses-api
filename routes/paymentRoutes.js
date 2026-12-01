import { Router } from "express";
import * as payments from "../controllers/paymentController.js";
import { requireAuth } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import { confirmPaymentRules, paymentIdRules } from "../validators/paymentValidators.js";

export function createPaymentRoutes(codeLimiter) {
  const router = Router();

  router.get("/:id", requireAuth, validate(paymentIdRules), payments.getById);
  router.post(
    "/:id/confirm",
    codeLimiter,
    requireAuth,
    requireJson,
    validate(confirmPaymentRules),
    payments.confirm
  );
  router.post("/:id/resend", codeLimiter, requireAuth, validate(paymentIdRules), payments.resend);

  return router;
}
