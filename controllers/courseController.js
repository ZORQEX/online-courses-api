import { courseService } from "../services/courseService.js";
import { pick } from "../utils/pick.js";
import { COURSE_FIELDS } from "../validators/courseValidators.js";

export async function list(req, res) {
  const { courses, meta } = await courseService.list(req.data, req.user);
  res.json({ data: courses, meta });
}

export async function getById(req, res) {
  res.json({ data: await courseService.getById(req.data.id, req.user) });
}

export async function create(req, res) {
  const course = await courseService.create(pick(req.data, COURSE_FIELDS));
  res.status(201).location(`/api/courses/${course.id}`).json({ data: course });
}

export async function update(req, res) {
  const course = await courseService.update(req.data.id, pick(req.data, COURSE_FIELDS));
  res.json({ data: course });
}

export async function remove(req, res) {
  res.json({ data: await courseService.remove(req.data.id) });
}

export async function uploadCover(req, res) {
  res.json({ data: await courseService.setCover(req.data.id, req.file.buffer) });
}
