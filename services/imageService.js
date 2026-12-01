import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { env } from "../config/env.js";
import { badRequest } from "../errors/AppError.js";

export const COVER_URL_PREFIX = "/uploads/covers/";

// Тип определяется по первым байтам файла: расширению и Content-Type от клиента доверять нельзя.
const SIGNATURES = [
  { extension: "jpg", matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  { extension: "png", matches: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  {
    extension: "webp",
    matches: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP"
  }
];

function startsWith(buffer, bytes) {
  return bytes.every((byte, index) => buffer[index] === byte);
}

export function detectImageExtension(buffer) {
  return SIGNATURES.find((signature) => signature.matches(buffer))?.extension ?? null;
}

export function createImageService({ directory }) {
  return {
    // Сохраняет проверенное изображение под случайным именем и возвращает его URL.
    async saveCover(buffer) {
      const extension = detectImageExtension(buffer);
      if (!extension) throw badRequest("Файл не является изображением JPEG, PNG или WebP");

      const fileName = `${randomUUID()}.${extension}`;
      await mkdir(directory, { recursive: true });
      await writeFile(resolve(directory, fileName), buffer, { flag: "wx" });

      return COVER_URL_PREFIX + fileName;
    },

    // Удаляет только загруженные файлы; картинки из репозитория не трогает.
    async removeCover(coverUrl) {
      if (!coverUrl?.startsWith(COVER_URL_PREFIX)) return;

      try {
        await unlink(resolve(directory, basename(coverUrl)));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  };
}

export const imageService = createImageService({ directory: resolve(env.uploadDir) });
