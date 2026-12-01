import { enrollmentService } from "../services/enrollmentService.js";

export async function listOwn(req, res) {
  res.json({ data: await enrollmentService.listOwn(req.user.id) });
}

export async function listStudents(req, res) {
  res.json({ data: await enrollmentService.listStudents(req.data.id) });
}
