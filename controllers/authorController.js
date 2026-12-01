import { authorService } from "../services/authorService.js";
import { emptyToNull, pick } from "../utils/pick.js";
import { AUTHOR_FIELDS } from "../validators/authorValidators.js";

const authorData = (data) => emptyToNull(pick(data, AUTHOR_FIELDS), ["quote"]);

export async function list(req, res) {
  res.json({ data: await authorService.list(req.user) });
}

export async function getById(req, res) {
  res.json({ data: await authorService.getById(req.data.id, req.user) });
}

export async function create(req, res) {
  const author = await authorService.create(authorData(req.data));
  res.status(201).location(`/api/authors/${author.id}`).json({ data: author });
}

export async function update(req, res) {
  res.json({ data: await authorService.update(req.data.id, authorData(req.data)) });
}

export async function remove(req, res) {
  res.json({ data: await authorService.remove(req.data.id) });
}
