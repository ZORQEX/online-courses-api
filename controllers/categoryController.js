import { categoryService } from "../services/categoryService.js";
import { pick } from "../utils/pick.js";
import { CATEGORY_FIELDS } from "../validators/categoryValidators.js";

export async function list(req, res) {
  res.json({ data: await categoryService.list(req.user) });
}

export async function getById(req, res) {
  res.json({ data: await categoryService.getById(req.data.id, req.user) });
}

export async function create(req, res) {
  const category = await categoryService.create(pick(req.data, CATEGORY_FIELDS));
  res.status(201).location(`/api/categories/${category.id}`).json({ data: category });
}

export async function update(req, res) {
  const category = await categoryService.update(req.data.id, pick(req.data, CATEGORY_FIELDS));
  res.json({ data: category });
}

export async function remove(req, res) {
  res.json({ data: await categoryService.remove(req.data.id) });
}
