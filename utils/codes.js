import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";

export const CODE_TTL_MS = 10 * 60 * 1000;
export const RESEND_PAUSE_MS = 60 * 1000;

// Шесть цифр из криптографически стойкого генератора.
export const generateCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

// В базе хранится только HMAC: по утечке таблицы код не восстановить без секрета сервера.
export const hashCode = (code, context) =>
  createHmac("sha256", env.jwtSecret).update(`${context}:${code}`).digest("hex");

export function codeMatches(code, context, hash) {
  const actual = Buffer.from(hashCode(code, context), "hex");
  const expected = Buffer.from(hash ?? "", "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Алфавит без похожих знаков (0 и O, 1 и I).
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export const generateCertificateCode = () => `KS-${group()}-${group()}`;

// a***a@mail.kz — чтобы показать, куда ушёл код, не раскрывая адрес целиком.
export function maskEmail(email) {
  const [name, domain] = email.split("@");
  return `${name[0]}***${name.length > 1 ? name.at(-1) : ""}@${domain}`;
}
