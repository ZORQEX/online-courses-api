import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";

// Письма, отправленные в режиме memory (их читают тесты).
export const outbox = [];

function createTransport(settings) {
  if (settings.transport === "smtp") {
    const smtp = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      auth: settings.user ? { user: settings.user, pass: settings.password } : undefined,
      connectionTimeout: 10_000,
      socketTimeout: 15_000
    });
    return (message) => smtp.sendMail(message);
  }

  if (settings.transport === "file") {
    const directory = resolve(settings.outboxDir);

    return async (message) => {
      await mkdir(directory, { recursive: true });
      const name = `${Date.now()}-${randomUUID().slice(0, 8)}.json`;
      const content = JSON.stringify({ ...message, date: new Date().toISOString() }, null, 2);
      // Файлы содержат коды подтверждения, поэтому доступны только владельцу.
      await writeFile(join(directory, name), content, { mode: 0o600 });
    };
  }

  return async (message) => outbox.push(message);
}

export function createMailService({ transport, from }) {
  const pending = new Set();

  // Сбой почты не должен ронять регистрацию или оплату: возвращается false.
  async function send(message) {
    try {
      await transport({ from, ...message });
      return true;
    } catch (error) {
      console.error(`Не удалось отправить письмо «${message.subject}»:`, error.message || error.code);
      return false;
    }
  }

  return {
    send,
    // Отправка без ожидания: время ответа не выдаёт, существует ли адрес.
    sendLater(task) {
      const promise = Promise.resolve()
        .then(task)
        .catch((error) => console.error("Ошибка фоновой отправки:", error.message))
        .finally(() => pending.delete(promise));
      pending.add(promise);
    },
    flush: () => Promise.all(pending)
  };
}

export const mailService = createMailService({
  transport: createTransport(env.mail),
  from: env.mail.from
});
