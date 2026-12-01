import { lessonService } from "../services/lessonService.js";
import { pick } from "../utils/pick.js";
import { LESSON_FIELDS } from "../validators/lessonValidators.js";

export async function listByCourse(req, res) {
  res.json({ data: await lessonService.listByCourse(req.data.courseId, req.user) });
}

export async function getById(req, res) {
  res.json({ data: await lessonService.getById(req.data.id, req.user) });
}

export async function create(req, res) {
  const lesson = await lessonService.create(req.data.courseId, pick(req.data, LESSON_FIELDS));
  res.status(201).location(`/api/lessons/${lesson.id}`).json({ data: lesson });
}

export async function update(req, res) {
  res.json({ data: await lessonService.update(req.data.id, pick(req.data, LESSON_FIELDS)) });
}

export async function remove(req, res) {
  res.json({ data: await lessonService.remove(req.data.id) });
}
