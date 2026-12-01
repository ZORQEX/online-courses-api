import { body, param, query } from "express-validator";

const MAX_INT = 2147483647;

export const idParam = (name = "id") =>
  param(name)
    .isInt({ min: 1, max: MAX_INT })
    .withMessage("Идентификатор должен быть положительным целым числом")
    .toInt();

// Поле тела запроса: обязательное при создании, необязательное при изменении (PATCH).
export const field = (name, optional) =>
  optional ? body(name).optional() : body(name).exists().withMessage("Обязательное поле").bail();

// Строка без нулевого байта: PostgreSQL такой символ не принимает.
export const string = (chain) =>
  chain
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .custom((value) => !value.includes("\u0000"))
    .withMessage("Недопустимый символ")
    .bail();

// Одно значение из списка. Проверка строки отсекает массивы вида ?level=a&level=b.
export const oneOf = (chain, values) =>
  string(chain).isIn(values).withMessage(`Допустимые значения: ${values.join(", ")}`);

export const queryInt = (name, min, max) =>
  query(name)
    .optional()
    .custom((value) => typeof value === "string")
    .withMessage(`Должно быть целое число от ${min} до ${max}`)
    .bail()
    .isInt({ min, max })
    .withMessage(`Должно быть целое число от ${min} до ${max}`)
    .toInt();

export const text = (name, { min, max, optional = false }) =>
  string(field(name, optional))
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

export const code = () =>
  field("code")
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .matches(/^\d{6}$/)
    .withMessage("Код состоит из 6 цифр");

// Массив коротких непустых строк: варианты ответа, список навыков.
export const stringList = (name, { min = 0, max, length, optional = true }) =>
  field(name, optional)
    .custom(
      (value) =>
        Array.isArray(value) &&
        value.length >= min &&
        value.length <= max &&
        value.every(
          (item) =>
            typeof item === "string" &&
            item.trim().length > 0 &&
            item.length <= length &&
            !item.includes("\u0000")
        )
    )
    .withMessage(`Массив до ${max} непустых строк, каждая не длиннее ${length} символов`);
