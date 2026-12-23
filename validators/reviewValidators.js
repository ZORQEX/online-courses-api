import { idParam, integer, queryInt, text } from "./common.js";

export const REVIEW_FIELDS = ["rating", "comment"];

export const courseReviewRules = [idParam("courseId")];
export const listReviewRules = [idParam("courseId"), queryInt("page", 1, 10000), queryInt("limit", 1, 50)];
export const saveReviewRules = [
  idParam("courseId"),
  integer("rating", { min: 1, max: 5 }),
  text("comment", { min: 0, max: 1000, optional: true })
];
export const reviewIdRules = [idParam()];
