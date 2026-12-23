import { reviewService } from "../services/reviewService.js";

export async function list(req, res) {
  const { reviews, meta } = await reviewService.list(req.data.courseId, req.data, req.user);
  res.json({ data: reviews, meta });
}

export async function getOwn(req, res) {
  const { review, canReview } = await reviewService.getOwn(req.data.courseId, req.user);
  res.json({ data: review, meta: { canReview } });
}

export async function saveOwn(req, res) {
  const { review, created } = await reviewService.saveOwn(req.data.courseId, req.user, req.data);
  res.status(created ? 201 : 200).json({ data: review });
}

export async function removeOwn(req, res) {
  res.json({ data: await reviewService.removeOwn(req.data.courseId, req.user) });
}

export async function remove(req, res) {
  res.json({ data: await reviewService.removeById(req.data.id) });
}
