import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { unauthorized } from "../errors/AppError.js";

const ALGORITHM = "HS256";

export function issueAccessToken(user) {
  return jwt.sign({ role: user.role }, env.jwtSecret, {
    algorithm: ALGORITHM,
    expiresIn: env.jwtExpiresIn,
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
    subject: String(user.id)
  });
}

// Возвращает id пользователя из проверенного токена.
export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: [ALGORITHM],
      issuer: env.jwtIssuer,
      audience: env.jwtAudience
    });

    return Number(payload.sub);
  } catch (error) {
    throw unauthorized(
      error.name === "TokenExpiredError" ? "Срок действия токена истёк" : "Недействительный токен"
    );
  }
}
