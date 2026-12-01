import { Router } from "express";
import * as orders from "../controllers/orderController.js";
import * as payments from "../controllers/paymentController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { validate } from "../middleware/validate.js";
import {
  createOrderRules,
  listOrderRules,
  orderIdRules,
  orderStatusRules
} from "../validators/orderValidators.js";
import { createPaymentRules } from "../validators/paymentValidators.js";

const admin = [requireAuth, requireRole("admin")];

export function createOrderRoutes(codeLimiter) {
  const orderRoutes = Router();

  orderRoutes.post("/", requireAuth, requireJson, validate(createOrderRules), orders.create);
  // /my объявлен раньше /:id, иначе «my» разбиралось бы как идентификатор.
  orderRoutes.get("/my", requireAuth, orders.listOwn);
  orderRoutes.get("/", admin, validate(listOrderRules), orders.listAll);
  orderRoutes.get("/:id", requireAuth, validate(orderIdRules), orders.getById);
  orderRoutes.patch("/:id/cancel", requireAuth, validate(orderIdRules), orders.cancel);
  orderRoutes.patch("/:id/status", admin, requireJson, validate(orderStatusRules), orders.setStatus);
  orderRoutes.post(
    "/:id/payments",
    codeLimiter,
    requireAuth,
    requireJson,
    validate(createPaymentRules),
    payments.create
  );

  return orderRoutes;
}
