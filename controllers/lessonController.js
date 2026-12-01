import { lessonService } from "../services/lessonService.js";
import { emptyToNull, pick } from "../utils/pick.js";
import { LESSON_FIELDS } from "../validators/lessonValidators.js";

const lessonData = (data) =>
  emptyToNull(pick(data, LESSON_FIELDS), ["task", "tip", "quizQuestion", "quizExplanation"]);

export async function listByCourse(req, res) {
  res.json({ data: await lessonService.listByCourse(req.data.courseId, req.user) });
}

export async function getById(req, res) {
  res.json({ data: await lessonService.getById(req.data.id, req.user) });
}

export async function answer(req, res) {
  res.json({ data: await lessonService.answer(req.data.id, req.user, req.data.answer) });
}

export async function create(req, res) {
  const lesson = await lessonService.create(req.data.courseId, lessonData(req.data));
  res.status(201).location(`/api/lessons/${lesson.id}`).json({ data: lesson });
}

export async function update(req, res) {
  res.json({ data: await lessonService.update(req.data.id, lessonData(req.data)) });
}

export async function remove(req, res) {
  res.json({ data: await lessonService.remove(req.data.id) });
}
