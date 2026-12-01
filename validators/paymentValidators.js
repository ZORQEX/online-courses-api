import { body } from "express-validator";
import { code, field, idParam, string, text } from "./common.js";

// Срок действия «ММ/ГГ»: карта действует до конца указанного месяца.
export function isFutureExpiry(value, now = new Date()) {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value);
  if (!match) return false;

  const [, month, year] = match;
  return new Date(2000 + Number(year), Number(month), 1) > now;
}

export const createPaymentRules = [
  idParam(),
  string(field("cardNumber"))
    .customSanitizer((value) => value.replace(/\s/g, ""))
    .matches(/^\d{16}$/)
    .withMessage("Номер карты состоит из 16 цифр"),
  string(body("expiry"))
    .custom((value) => isFutureExpiry(value))
    .withMessage("Срок действия в формате ММ/ГГ, не в прошлом"),
  string(body("cvc")).matches(/^\d{3}$/).withMessage("CVC — три цифры на обороте"),
  text("holder", { min: 2, max: 60 })
    .bail()
    .matches(/^[\p{L} .'-]+$/u)
    .withMessage("Имя как на карте: только буквы")
];

export const paymentIdRules = [idParam()];
export const confirmPaymentRules = [idParam(), code()];
