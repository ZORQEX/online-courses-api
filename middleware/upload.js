import multer from "multer";
import { badRequest } from "../errors/AppError.js";

export const MAX_COVER_BYTES = 2 * 1024 * 1024;

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Файл принимается в память и попадает на диск только после проверки содержимого.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_COVER_BYTES, files: 1, fields: 0, parts: 1 },
  fileFilter(req, file, callback) {
    if (ALLOWED_TYPES.has(file.mimetype)) return callback(null, true);
    callback(badRequest("Допустимы только изображения JPEG, PNG или WebP"));
  }
});

export const uploadCover = [
  upload.single("image"),
  (req, res, next) => {
    if (!req.file) throw badRequest("Передайте файл в поле image (multipart/form-data)");
    next();
  }
];
