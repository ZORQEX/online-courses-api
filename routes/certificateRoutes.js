import { Router } from "express";
import { param } from "express-validator";
import { getByCode } from "../controllers/certificateController.js";
import { validate } from "../middleware/validate.js";

const rules = [
  param("code")
    .toUpperCase()
    .matches(/^KS-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
    .withMessage("Номер сертификата вида KS-XXXX-XXXX")
];

export const certificateRoutes = Router();

certificateRoutes.get("/:code", validate(rules), getByCode);
