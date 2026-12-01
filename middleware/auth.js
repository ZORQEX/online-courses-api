import { forbidden, unauthorized } from "../errors/AppError.js";
import { authService } from "../services/authService.js";

function readBearerToken(req) {
  const header = req.get("authorization");
  if (header === undefined) return null;

  const [scheme, token, ...rest] = header.split(" ");
  if (scheme !== "Bearer" || !token || rest.length > 0) {
    throw unauthorized("Ожидается заголовок Authorization: Bearer <accessToken>");
  }

  return token;
}

// Пропускает только запросы с действующим токеном и кладёт пользователя в req.user.
export async function requireAuth(req, res, next) {
  const token = readBearerToken(req);
  if (!token) throw unauthorized();

  req.user = await authService.authenticate(token);
  next();
}

// Для открытых маршрутов, где администратор видит больше гостя.
// Без токена запрос проходит как гостевой, но неверный токен всё равно даёт 401.
export async function optionalAuth(req, res, next) {
  const token = readBearerToken(req);
  if (token) req.user = await authService.authenticate(token);
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
