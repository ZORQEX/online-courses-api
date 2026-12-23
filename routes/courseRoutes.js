import { Router } from "express";
import * as courses from "../controllers/courseController.js";
import * as enrollments from "../controllers/enrollmentController.js";
import * as lessons from "../controllers/lessonController.js";
import * as reviews from "../controllers/reviewController.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import { requireJson } from "../middleware/requireJson.js";
import { uploadCover } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import {
  courseIdRules,
  createCourseRules,
  listCourseRules,
  updateCourseRules
} from "../validators/courseValidators.js";
import { courseLessonsRules, createLessonRules } from "../validators/lessonValidators.js";
import { courseReviewRules, listReviewRules, saveReviewRules } from "../validators/reviewValidators.js";

const admin = [requireAuth, requireRole("admin")];

export const courseRoutes = Router();

courseRoutes.get("/", optionalAuth, validate(listCourseRules), courses.list);
courseRoutes.get("/:id", optionalAuth, validate(courseIdRules), courses.getById);
courseRoutes.post("/", admin, requireJson, validate(createCourseRules), courses.create);
courseRoutes.patch("/:id", admin, requireJson, validate(updateCourseRules), courses.update);
courseRoutes.delete("/:id", admin, validate(courseIdRules), courses.remove);
// Права проверяются до приёма файла, чтобы посторонние не могли ничего загрузить.
courseRoutes.post("/:id/cover", admin, validate(courseIdRules), uploadCover, courses.uploadCover);

courseRoutes.get("/:id/students", admin, validate(courseIdRules), enrollments.listStudents);

courseRoutes.get("/:courseId/lessons", optionalAuth, validate(courseLessonsRules), lessons.listByCourse);
courseRoutes.post("/:courseId/lessons", admin, requireJson, validate(createLessonRules), lessons.create);

courseRoutes.get("/:courseId/reviews", optionalAuth, validate(listReviewRules), reviews.list);
// «my» объявлен рядом со списком: путь /reviews/my не пересекается ни с одним идентификатором.
courseRoutes.get("/:courseId/reviews/my", requireAuth, validate(courseReviewRules), reviews.getOwn);
courseRoutes.put("/:courseId/reviews/my", requireAuth, requireJson, validate(saveReviewRules), reviews.saveOwn);
courseRoutes.delete("/:courseId/reviews/my", requireAuth, validate(courseReviewRules), reviews.removeOwn);
