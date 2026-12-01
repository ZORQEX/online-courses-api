import { atLeastOne, idParam, integer, text } from "./common.js";

export const LESSON_FIELDS = ["title", "content", "position", "durationMinutes"];

const rules = (optional) => [
  text("title", { min: 3, max: 150, optional }),
  text("content", { min: 10, max: 20000, optional }),
  integer("position", { min: 1, max: 1000, optional }),
  integer("durationMinutes", { min: 1, max: 600, optional })
];

export const lessonIdRules = [idParam()];
export const courseLessonsRules = [idParam("courseId")];
export const createLessonRules = [idParam("courseId"), ...rules(false)];
export const updateLessonRules = [idParam(), atLeastOne(LESSON_FIELDS), ...rules(true)];
