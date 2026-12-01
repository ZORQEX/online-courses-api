import { body } from "express-validator";
import { atLeastOne, idParam, integer, stringList, text } from "./common.js";

export const LESSON_FIELDS = [
  "title",
  "content",
  "position",
  "durationMinutes",
  "task",
  "tip",
  "quizQuestion",
  "quizOptions",
  "quizAnswer",
  "quizExplanation"
];

const rules = (optional) => [
  text("title", { min: 3, max: 150, optional }),
  text("content", { min: 10, max: 20000, optional }),
  integer("position", { min: 1, max: 1000, optional }),
  integer("durationMinutes", { min: 1, max: 600, optional }),
  text("task", { min: 0, max: 1000, optional: true }),
  text("tip", { min: 0, max: 500, optional: true }),
  text("quizQuestion", { min: 0, max: 300, optional: true }),
  stringList("quizOptions", { max: 6, length: 200 }),
  integer("quizAnswer", { min: 0, max: 5, optional: true }),
  text("quizExplanation", { min: 0, max: 500, optional: true })
];

export const lessonIdRules = [idParam()];
export const courseLessonsRules = [idParam("courseId")];
export const createLessonRules = [idParam("courseId"), ...rules(false)];
export const updateLessonRules = [idParam(), atLeastOne(LESSON_FIELDS), ...rules(true)];

export const answerRules = [
  idParam(),
  body("answer")
    .optional()
    .custom((value) => Number.isInteger(value) && value >= 0 && value <= 5)
    .withMessage("Номер варианта — целое число от 0")
];
