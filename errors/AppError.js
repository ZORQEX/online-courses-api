// Ожидаемая ошибка, которую можно показать клиенту вместе с HTTP-статусом.
export class AppError extends Error {
  // code — признак для клиента, например EMAIL_NOT_VERIFIED.
  constructor(status, message, details, code) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

export const badRequest = (message, details) => new AppError(400, message, details);
export const unauthorized = (message = "Требуется авторизация") => new AppError(401, message);
export const forbidden = (message = "Недостаточно прав", code) =>
  new AppError(403, message, undefined, code);
export const paymentDeclined = (message) => new AppError(402, message, undefined, "PAYMENT_DECLINED");
export const notFound = (message) => new AppError(404, message);
export const conflict = (message) => new AppError(409, message);
