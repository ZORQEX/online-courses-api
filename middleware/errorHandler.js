import multer from "multer";
import { AppError, notFound } from "../errors/AppError.js";

export function routeNotFound(req, res, next) {
  next(notFound(`Маршрут ${req.method} ${req.path} не существует`));
}

// Приводит любую ошибку к статусу и безопасному для клиента сообщению.
function describe(error) {
  if (error instanceof AppError) return error;

  if (error instanceof multer.MulterError) {
    return error.code === "LIMIT_FILE_SIZE"
      ? new AppError(413, "Изображение больше 2 МБ")
      : new AppError(400, "Разрешён один файл в поле image без других полей");
  }

  if (error.type === "entity.parse.failed") return new AppError(400, "Некорректный JSON");
  if (error.type === "entity.too.large") return new AppError(413, "Слишком большое тело запроса");

  // Прочие ошибки разбора запроса от Express и body-parser.
  if (error.status >= 400 && error.status < 500) {
    return new AppError(error.status, "Некорректный запрос");
  }

  if (error.message?.startsWith("Unexpected end of form") || error.message?.startsWith("Malformed")) {
    return new AppError(400, "Некорректные данные формы");
  }

  // Внутренние подробности (SQL, пути, стек) клиенту не отправляются.
  return new AppError(500, "Внутренняя ошибка сервера");
}

// Единственное место, где формируются ответы об ошибках.
export function errorHandler(error, req, res, next) {
  const { status, message, details, code } = describe(error);

  if (status >= 500) {
    console.error(`${req.method} ${req.originalUrl}`, error);
  }

  if (res.headersSent) return next(error);

  if (status === 401) res.set("WWW-Authenticate", "Bearer");

  res.status(status).json({
    error: { status, message, ...(code && { code }), ...(details && { details }) }
  });
}
