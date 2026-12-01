import { env } from "../config/env.js";
import { authService } from "../services/authService.js";

export async function register(req, res) {
  const user = await authService.register(req.data);
  res.status(201).json({ data: user });
}

export async function login(req, res) {
  const { accessToken, user } = await authService.login(req.data);
  // Токен не должен оставаться в кэшах браузера и прокси.
  res.set("Cache-Control", "no-store");
  res.json({ data: { accessToken, tokenType: "Bearer", expiresIn: env.jwtExpiresIn, user } });
}

export function me(req, res) {
  res.json({ data: req.user });
}
