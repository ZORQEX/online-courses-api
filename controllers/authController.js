import { env } from "../config/env.js";
import { authService } from "../services/authService.js";
import { maskEmail } from "../utils/codes.js";

const CODE_SENT = "Если такой адрес зарегистрирован, мы отправили на него код";

// Токен не должен оставаться в кэшах браузера и прокси.
function sendSession(res, { accessToken, user }) {
  res.set("Cache-Control", "no-store");
  res.json({ data: { accessToken, tokenType: "Bearer", expiresIn: env.jwtExpiresIn, user } });
}

export async function register(req, res) {
  const user = await authService.register(req.data);
  res.status(201).json({
    data: { ...user, verificationRequired: true, sentTo: maskEmail(user.email) }
  });
}

export async function verify(req, res) {
  sendSession(res, await authService.verifyEmail(req.data));
}

export function resend(req, res) {
  authService.resendVerification(req.data);
  res.json({ data: { message: CODE_SENT } });
}

export async function login(req, res) {
  sendSession(res, await authService.login(req.data));
}

export function forgotPassword(req, res) {
  authService.forgotPassword(req.data);
  res.json({ data: { message: CODE_SENT } });
}

export async function resetPassword(req, res) {
  sendSession(res, await authService.resetPassword(req.data));
}

export function me(req, res) {
  res.json({ data: req.user });
}
