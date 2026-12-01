import { atLeastOne, idParam, text } from "./common.js";

export const AUTHOR_FIELDS = ["name", "headline", "bio", "quote"];

const rules = (optional) => [
  text("name", { min: 2, max: 100, optional }),
  text("headline", { min: 2, max: 150, optional }),
  text("bio", { min: 10, max: 1000, optional }),
  text("quote", { min: 0, max: 300, optional: true })
];

export const authorIdRules = [idParam()];
export const createAuthorRules = rules(false);
export const updateAuthorRules = [idParam(), atLeastOne(AUTHOR_FIELDS), ...rules(true)];
