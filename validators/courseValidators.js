import { query } from "express-validator";
import { atLeastOne, boolean, field, idParam, integer, text } from "./common.js";

export const COURSE_LEVELS = ["beginner", "intermediate", "advanced"];
export const COURSE_SORTS = ["newest", "title", "price_asc", "price_desc"];
export const COURSE_FIELDS = ["title", "description", "price", "level", "isPublished", "categoryId"];
export const MAX_PRICE = 10_000_000;

const rules = (optional) => [
  text("title", { min: 3, max: 150, optional }),
  text("description", { min: 10, max: 2000, optional }),
  integer("price", { min: 0, max: MAX_PRICE, optional }),
  field("level", optional)
    .isIn(COURSE_LEVELS)
    .withMessage(`Допустимые значения: ${COURSE_LEVELS.join(", ")}`),
  boolean("isPublished", { optional: true }),
  integer("categoryId", { min: 1, optional })
];

const queryInt = (name, min, max) =>
  query(name)
    .optional()
    .isInt({ min, max })
    .withMessage(`Должно быть целое число от ${min} до ${max}`)
    .toInt();

export const listCourseRules = [
  query("search")
    .optional()
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Не длиннее 100 символов"),
  queryInt("categoryId", 1, 2147483647),
  query("level")
    .optional()
    .isIn(COURSE_LEVELS)
    .withMessage(`Допустимые значения: ${COURSE_LEVELS.join(", ")}`),
  queryInt("minPrice", 0, MAX_PRICE),
  queryInt("maxPrice", 0, MAX_PRICE),
  query("sort")
    .optional()
    .isIn(COURSE_SORTS)
    .withMessage(`Допустимые значения: ${COURSE_SORTS.join(", ")}`),
  queryInt("page", 1, 10000),
  queryInt("limit", 1, 50)
];

export const courseIdRules = [idParam()];
export const createCourseRules = rules(false);
export const updateCourseRules = [idParam(), atLeastOne(COURSE_FIELDS), ...rules(true)];
