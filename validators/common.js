import { body, param } from "express-validator";

const MAX_INT = 2147483647;

export const idParam = (name = "id") =>
  param(name)
    .isInt({ min: 1, max: MAX_INT })
    .withMessage("Идентификатор должен быть положительным целым числом")
    .toInt();

// Поле тела запроса: обязательное при создании, необязательное при изменении (PATCH).
export const field = (name, optional) =>
  optional ? body(name).optional() : body(name).exists().withMessage("Обязательное поле").bail();

export const text = (name, { min, max, optional = false }) =>
  field(name, optional)
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .trim()
    .isLength({ min, max })
    .withMessage(`Длина от ${min} до ${max} символов`);

// Числа в JSON передаются числами: строка "100" не принимается.
export const integer = (name, { min, max = MAX_INT, optional = false }) =>
  field(name, optional)
    .custom((value) => Number.isInteger(value) && value >= min && value <= max)
    .withMessage(`Должно быть целое число от ${min} до ${max}`);

export const boolean = (name, { optional = false } = {}) =>
  field(name, optional)
    .custom((value) => typeof value === "boolean")
    .withMessage("Должно быть true или false");

// PATCH без единого известного поля бессмысленен.
export const atLeastOne = (names) =>
  body()
    .custom((value) => names.some((name) => value?.[name] !== undefined))
    .withMessage(`Передайте хотя бы одно поле: ${names.join(", ")}`);
