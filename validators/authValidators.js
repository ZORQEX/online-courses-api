import { text, field } from "./common.js";

const email = () =>
  field("email")
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("Некорректный email")
    .isLength({ max: 254 })
    .withMessage("Слишком длинный email");

export const registerRules = [
  text("name", { min: 2, max: 100 }),
  email(),
  field("password")
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .isLength({ min: 8, max: 128 })
    .withMessage("Длина пароля от 8 до 128 символов")
    .matches(/\p{L}/u)
    .withMessage("Пароль должен содержать букву")
    .matches(/\d/)
    .withMessage("Пароль должен содержать цифру")
];

export const loginRules = [
  email(),
  field("password")
    .isString()
    .withMessage("Должна быть строка")
    .bail()
    .isLength({ min: 1, max: 128 })
    .withMessage("Введите пароль")
];
