import { atLeastOne, idParam, text } from "./common.js";

export const CATEGORY_FIELDS = ["name", "slug", "description"];

const rules = (optional) => [
  text("name", { min: 2, max: 100, optional }),
  text("slug", { min: 2, max: 100, optional })
    .bail()
    .matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .withMessage("Только строчные латинские буквы, цифры и дефис"),
  text("description", { min: 0, max: 500, optional: true })
];

export const categoryIdRules = [idParam()];
export const createCategoryRules = rules(false);
export const updateCategoryRules = [idParam(), atLeastOne(CATEGORY_FIELDS), ...rules(true)];
