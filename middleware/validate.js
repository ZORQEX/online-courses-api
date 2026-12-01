import { matchedData, validationResult } from "express-validator";
import { badRequest } from "../errors/AppError.js";

// Запускает правила и складывает в req.data только проверенные поля.
export function validate(rules) {
  return [
    ...rules,
    (req, res, next) => {
      const result = validationResult(req);

      if (!result.isEmpty()) {
        const details = result
          .array({ onlyFirstError: true })
          .map(({ path, msg, location }) => ({ field: path || location, message: msg }));
        throw badRequest("Ошибка проверки данных", details);
      }

      req.data = matchedData(req, { includeOptionals: false });
      next();
    }
  ];
}
