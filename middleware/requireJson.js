import { badRequest } from "../errors/AppError.js";

// Тело запроса принимается только в JSON и только объектом.
export function requireJson(req, res, next) {
  if (!req.is("application/json")) {
    throw badRequest("Тело запроса должно быть в формате JSON (Content-Type: application/json)");
  }

  if (typeof req.body !== "object" || req.body === null || Array.isArray(req.body)) {
    throw badRequest("Ожидается JSON-объект");
  }

  next();
}
