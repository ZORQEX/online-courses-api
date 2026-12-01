import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

const WINDOW_MS = 15 * 60 * 1000;

function createLimiter(limit, message) {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({ error: { status: 429, message } });
    }
  });
}

// Фабрики нужны, чтобы у каждого экземпляра приложения был свой счётчик (важно для тестов).
export const createApiLimiter = (limit = env.rateLimitMax) =>
  createLimiter(limit, "Слишком много запросов, повторите позже");

export const createAuthLimiter = (limit = env.authRateLimitMax) =>
  createLimiter(limit, "Слишком много попыток входа и регистрации, повторите через 15 минут");

// Ввод и повторная отправка кодов, оплата.
export const createCodeLimiter = (limit = env.codeRateLimitMax) =>
  createLimiter(limit, "Слишком много попыток с кодами, повторите через 15 минут");
