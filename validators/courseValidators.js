import { query } from "express-validator";
import {
  atLeastOne,
  boolean,
  field,
  idParam,
  integer,
  oneOf,
  queryInt,
  string,
  stringList,
  text
} from "./common.js";

export const COURSE_LEVELS = ["beginner", "intermediate", "advanced"];
export const COURSE_SORTS = ["newest", "title", "price_asc", "price_desc", "rating"];
export const COURSE_FIELDS = [
  "title",
  "description",
  "price",
  "level",
  "isPublished",
  "categoryId",
  "authorId",
  "outcomes",
  "project"
];
export const MAX_PRICE = 10_000_000;

const rules = (optional) => [
  text("title", { min: 3, max: 150, optional }),
  text("description", { min: 10, max: 2000, optional }),
  integer("price", { min: 0, max: MAX_PRICE, optional }),
  oneOf(field("level", optional), COURSE_LEVELS),
  boolean("isPublished", { optional: true }),
  integer("categoryId", { min: 1, optional }),
  // null убирает автора у курса.
  field("authorId", true)
    .custom((value) => value === null || (Number.isInteger(value) && value > 0 && value <= 2147483647))
    .withMessage("Идентификатор автора или null"),
  stringList("outcomes", { max: 8, length: 200 }),
  text("project", { min: 0, max: 600, optional: true })
];

export const listCourseRules = [
  string(query("search").optional())
    .trim()
    .isLength({ max: 100 })
    .withMessage("Не длиннее 100 символов"),
  queryInt("categoryId", 1, 2147483647),
  oneOf(query("level").optional(), COURSE_LEVELS),
  queryInt("minPrice", 0, MAX_PRICE),
  queryInt("maxPrice", 0, MAX_PRICE),
  oneOf(query("sort").optional(), COURSE_SORTS),
  queryInt("page", 1, 10000),
  queryInt("limit", 1, 50)
];

export const courseIdRules = [idParam()];
export const createCourseRules = rules(false);
export const updateCourseRules = [idParam(), atLeastOne(COURSE_FIELDS), ...rules(true)];
