import { body, query } from "express-validator";
import { field, idParam, oneOf } from "./common.js";

export const ORDER_STATUSES = ["new", "paid", "cancelled"];
export const MAX_COURSES_PER_ORDER = 20;

export const createOrderRules = [
  field("courseIds")
    .isArray({ min: 1, max: MAX_COURSES_PER_ORDER })
    .withMessage(`Массив от 1 до ${MAX_COURSES_PER_ORDER} идентификаторов курсов`)
    .bail()
    .custom((ids) => ids.every((id) => Number.isInteger(id) && id > 0 && id <= 2147483647))
    .withMessage("Идентификаторы курсов должны быть положительными целыми числами")
    .bail()
    .custom((ids) => new Set(ids).size === ids.length)
    .withMessage("Курсы не должны повторяться")
];

export const orderIdRules = [idParam()];

export const listOrderRules = [oneOf(query("status").optional(), ORDER_STATUSES)];

export const orderStatusRules = [idParam(), oneOf(body("status"), ["paid", "cancelled"])];
