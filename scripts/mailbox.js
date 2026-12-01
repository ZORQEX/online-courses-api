// Локальный почтовый ящик для разработки: показывает письма, которые приложение
// сохранило в storage/outbox (режим MAIL_TRANSPORT=file).
//   npm run mailbox   →   http://localhost:8025
import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const directory = resolve(process.env.MAIL_OUTBOX_DIR || "storage/outbox");
const port = Number(process.env.MAILBOX_PORT || 8025);
const NAME = /^\d+-[0-9a-f]{8}\.json$/;

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function listMessages() {
  const names = await readdir(directory).catch(() => []);
  const latest = names.filter((name) => NAME.test(name)).sort().reverse().slice(0, 100);

  return Promise.all(
    latest.map(async (name) => ({ name, ...JSON.parse(await readFile(join(directory, name), "utf8")) }))
  );
}

const page = (body) => `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="4">
<title>Локальная почта</title><style>
body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f2f5fb;color:#1b2438}
main{max-width:640px;margin:0 auto;padding:20px 16px}
h1{font-size:22px;margin:0 0 4px}p.note{color:#55607a;margin:0 0 20px}
a{display:block;background:#fff;border-radius:10px;padding:14px 16px;margin-bottom:10px;color:inherit;text-decoration:none}
a:hover{outline:2px solid #1f3a93}b{display:block}span{color:#55607a;font-size:14px}
</style></head><body><main>${body}</main></body></html>`;

createServer(async (request, response) => {
  const send = (status, html) => {
    response.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    response.end(html);
  };

  // В письмах лежат коды, поэтому ящик отвечает только на обращения по локальному имени
  // (защита от подмены DNS чужим сайтом).
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(request.headers.host)) {
    return send(403, page("<h1>Доступ только с этого компьютера</h1>"));
  }

  try {
    const { pathname } = new URL(request.url, "http://localhost");

    if (pathname === "/") {
      const messages = await listMessages();
      const items = messages
        .map(
          (m) => `<a href="/message/${m.name}" target="_blank"><b>${escapeHtml(m.subject)}</b>
<span>${escapeHtml(m.to)}, ${escapeHtml(new Date(m.date).toLocaleString("ru-RU"))}</span></a>`
        )
        .join("");

      return send(
        200,
        page(`<h1>Локальная почта</h1><p class="note">Письма приложения на этом компьютере. Список обновляется сам.</p>
${items || "<p>Писем пока нет.</p>"}`)
      );
    }

    const name = pathname.replace("/message/", "");
    if (!NAME.test(name)) return send(404, page("<h1>Не найдено</h1>"));

    const message = JSON.parse(await readFile(join(directory, name), "utf8"));
    return send(200, message.html);
  } catch (error) {
    console.error(error.message);
    return send(500, page("<h1>Не удалось открыть письмо</h1>"));
  }
}).listen(port, "127.0.0.1", () => console.log(`Почтовый ящик: http://localhost:${port} (${directory})`));
