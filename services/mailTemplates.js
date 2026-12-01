import { env } from "../config/env.js";

const money = new Intl.NumberFormat("ru-RU");
const price = (value) => `${money.format(value)} ₸`;

// Имя и названия вводят пользователи, поэтому в HTML они экранируются.
export const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout(heading, blocks) {
  return `<!doctype html><html lang="ru"><body style="margin:0;background:#f2f5fb;font-family:Arial,sans-serif;color:#1b2438">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<div style="font-size:20px;font-weight:bold;color:#1f3a93;margin-bottom:16px">Конспект</div>
<div style="background:#ffffff;border-radius:12px;padding:28px">
<h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(heading)}</h1>
${blocks.join("\n")}
</div>
<p style="font-size:12px;color:#55607a;margin-top:16px">Учебный проект «Конспект». Если вы не выполняли это действие, просто удалите письмо.</p>
</div></body></html>`;
}

const paragraph = (text) => `<p style="font-size:15px;line-height:1.5;margin:0 0 14px">${escapeHtml(text)}</p>`;
const bigCode = (code) =>
  `<div style="font-size:36px;font-weight:bold;letter-spacing:10px;background:#fff4bf;border-radius:10px;padding:16px;text-align:center;margin:0 0 14px">${code}</div>`;
const button = (label, hash) =>
  `<p style="margin:18px 0 0"><a href="${env.appUrl}/#${hash}" style="display:inline-block;background:#1f3a93;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px">${escapeHtml(label)}</a></p>`;

function letter(subject, heading, lines, { code, link } = {}) {
  const text = [heading, "", ...lines, code && `\nКод: ${code}`, link && `\n${link.label}: ${env.appUrl}/#${link.hash}`]
    .filter((line) => line !== undefined && line !== false)
    .join("\n");

  const blocks = lines.map(paragraph);
  if (code) blocks.splice(1, 0, bigCode(code));
  if (link) blocks.push(button(link.label, link.hash));

  return { subject, text, html: layout(heading, blocks) };
}

export const templates = {
  verify: (user, code) =>
    letter(`${code} — код подтверждения почты`, `Здравствуйте, ${user.name}!`, [
      "Введите этот код на сайте, чтобы подтвердить почту.",
      "Код действует 10 минут. Никому его не сообщайте."
    ], { code }),

  reset: (user, code) =>
    letter(`${code} — код для смены пароля`, "Смена пароля", [
      `${user.name}, введите этот код на сайте и задайте новый пароль.`,
      "Код действует 10 минут. Если вы не просили сменить пароль, ничего делать не нужно."
    ], { code }),

  paymentCode: ({ user, amount, last4, code }) =>
    letter(`${code} — подтверждение оплаты`, "Подтвердите оплату", [
      `Оплата ${price(amount)} картой •••• ${last4}.`,
      "Это тестовый платёж: деньги не списываются.",
      "Код действует 10 минут. Никому его не сообщайте."
    ], { code }),

  orderCreated: ({ user, order, titles }) =>
    letter(
      `Заявка № ${order.id} оформлена`,
      order.status === "paid" ? "Курсы открыты" : "Заявка оформлена",
      [
        `${user.name}, в заявке: ${titles.join(", ")}.`,
        order.status === "paid"
          ? "Курсы бесплатные — можно начинать прямо сейчас."
          : `К оплате ${price(order.total)}. Уроки откроются сразу после оплаты.`
      ],
      {
        link:
          order.status === "paid"
            ? { label: "Начать учиться", hash: "/learn" }
            : { label: "Перейти к оплате", hash: `/pay/${order.id}` }
      }
    ),

  receipt: ({ user, payment, titles }) =>
    letter(`Чек № ${payment.receiptNumber}`, "Оплата прошла", [
      `${user.name}, мы получили ${price(payment.amount)} с карты •••• ${payment.cardLast4}.`,
      `Курсы: ${titles.join(", ")}.`,
      "Тестовый платёж учебного проекта, не является фискальным чеком."
    ], { link: { label: "Открыть чек", hash: `/receipt/${payment.id}` } }),

  orderCancelled: ({ user, order, refunded }) =>
    letter(`Заявка № ${order.id} отменена`, "Заявка отменена", [
      `${user.name}, доступ к курсам этой заявки закрыт.`,
      refunded
        ? `Тестовый платёж ${price(order.total)} помечен как возвращённый.`
        : "Оплата по заявке не проводилась."
    ]),

  certificate: ({ user, courseTitle, code }) =>
    letter("Ваш сертификат готов", "Поздравляем!", [
      `${user.name}, вы прошли все уроки курса «${courseTitle}».`,
      `Номер сертификата: ${code}.`
    ], { link: { label: "Открыть сертификат", hash: `/certificate/${code}` } })
};
