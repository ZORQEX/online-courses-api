import { api, getConfig } from "../api.js";
import { checkoutSteps } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { getUser } from "../session.js";
import {
  codeField,
  emptyState,
  field,
  formError,
  formatDateTime,
  formatMoney,
  handleSubmit,
  mailboxHint,
  resendButton
} from "../ui.js";

const groups = (value) => value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
const expiryMask = (value) => value.replace(/\D/g, "").slice(0, 4).replace(/^(\d{2})(\d)/, "$1/$2");
const brandOf = (number) => (number.startsWith("4") ? "Visa" : number.startsWith("5") ? "Mastercard" : "Карта");

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function summary(order) {
  return h(
    "aside",
    { class: "summary" },
    h("h2", {}, `Заявка № ${order.id}`),
    h("ul", { class: "summary-items" }, order.enrollments.map((item) => h("li", {}, h("span", {}, item.course.title), h("span", { class: "price" }, formatMoney(item.price))))),
    h("p", { class: "summary-total" }, h("span", {}, "Итого"), h("strong", { class: "price price-large" }, formatMoney(order.total)))
  );
}

const testBanner = () => h("p", { class: "test-banner" }, "Тестовый режим. Деньги не списываются, настоящие карты не принимаются.");

export async function payPage({ params }) {
  const [{ data: order }, config] = await Promise.all([api.get(`/orders/${params.id}`), getConfig()]);

  const wrap = (step, title, ...content) =>
    h("div", { class: "wrap checkout" }, checkoutSteps(step), h("h1", {}, title), content);

  if (order.status !== "new") {
    const paid = order.status === "paid";
    return wrap(
      paid ? 3 : 0,
      paid ? "Заявка уже оплачена" : "Заявка отменена",
      emptyState(
        paid ? "Курсы открыты" : "Оплатить отменённую заявку нельзя",
        paid ? "Можно переходить к урокам." : "Добавьте курсы в корзину ещё раз.",
        paid ? { href: "#/learn", label: "Мои курсы" } : { href: "#/catalog", label: "Выбрать курс" },
        paid ? "check" : "cart"
      )
    );
  }

  const root = h("div", { class: "wrap checkout" });
  const show = (step, title, ...content) => {
    root.replaceChildren(checkoutSteps(step), h("h1", {}, title), ...content);
    window.scrollTo(0, 0);
  };

  function cardStep(message) {
    const preview = {
      brand: h("span", { class: "plastic-brand" }, "Карта"),
      number: h("span", { class: "plastic-number" }, "•••• •••• •••• ••••"),
      holder: h("span", {}, "ИМЯ ФАМИЛИЯ"),
      expiry: h("span", {}, "ММ/ГГ")
    };

    const input = (name, props, mask) =>
      h("input", {
        name,
        required: true,
        ...props,
        oninput(event) {
          if (mask) event.target.value = mask(event.target.value);
          repaint();
        }
      });

    const number = input("cardNumber", { inputmode: "numeric", autocomplete: "off", placeholder: "0000 0000 0000 0000" }, groups);
    const expiry = input("expiry", { inputmode: "numeric", autocomplete: "off", placeholder: "ММ/ГГ" }, expiryMask);
    const cvc = input("cvc", { inputmode: "numeric", autocomplete: "off", type: "password", maxlength: "3", placeholder: "•••" }, (v) => v.replace(/\D/g, "").slice(0, 3));
    const holder = input("holder", { autocomplete: "off", placeholder: "TEST STUDENT", maxlength: "60" });

    function repaint() {
      preview.number.textContent = number.value.padEnd(19, "•").replace(/(.{4}) ?/g, "$1 ").trim();
      if (!number.value) preview.number.textContent = "•••• •••• •••• ••••";
      preview.brand.textContent = brandOf(number.value);
      preview.holder.textContent = holder.value.toUpperCase() || "ИМЯ ФАМИЛИЯ";
      preview.expiry.textContent = expiry.value || "ММ/ГГ";
    }

    const fill = (card) => {
      number.value = groups(card.number);
      expiry.value = `12/${String((new Date().getFullYear() + 3) % 100).padStart(2, "0")}`;
      cvc.value = "123";
      holder.value ||= "TEST STUDENT";
      repaint();
    };

    const form = h(
      "form",
      { class: "form pay-form" },
      field("Номер карты", number),
      h("div", { class: "form-row two" }, field("Срок", expiry), field("CVC", cvc)),
      field("Имя на карте", holder),
      formError(),
      h("button", { type: "submit", class: "button button-wide button-marker" }, `Оплатить ${formatMoney(order.total)}`),
      h("p", { class: "secure" }, icon("lock", 16), "Номер карты и CVC не сохраняются: остаются только 4 последние цифры.")
    );

    handleSubmit(form, async (data) => {
      const overlay = h("div", { class: "processing", role: "status" }, h("span", { class: "spinner" }), "Связываемся с банком…");
      form.append(overlay);
      try {
        // Короткая пауза показывает, что идёт обращение к банку, и не даёт нажать дважды.
        const [{ data: payment }] = await Promise.all([
          api.post(`/orders/${order.id}/payments`, {
            cardNumber: data.get("cardNumber"),
            expiry: data.get("expiry"),
            cvc: data.get("cvc"),
            holder: data.get("holder")
          }),
          delay(900)
        ]);
        codeStep(payment);
      } finally {
        overlay.remove();
      }
    });

    show(
      1,
      "Оплата",
      testBanner(),
      message ? h("p", { class: "notice notice-error", role: "alert" }, message) : "",
      h(
        "div",
        { class: "checkout-grid" },
        h(
          "div",
          {},
          h("div", { class: "plastic", "aria-hidden": "true" }, preview.brand, h("span", { class: "plastic-chip" }), preview.number, h("div", { class: "plastic-foot" }, preview.holder, preview.expiry)),
          h(
            "div",
            { class: "test-cards" },
            h("p", {}, "Тестовые карты — нажмите, чтобы подставить:"),
            config.payments.testCards.map((card) =>
              h("button", { type: "button", onclick: () => fill(card) }, h("span", {}, `${card.brand} •••• ${card.number.slice(-4)}`), h("small", {}, card.result))
            )
          ),
          form
        ),
        summary(order)
      )
    );
  }

  function codeStep(payment) {
    const form = h("form", { class: "form" });
    form.append(
      codeField(() => form.requestSubmit()),
      formError(),
      h("button", { type: "submit", class: "button button-wide button-marker" }, "Подтвердить оплату")
    );

    handleSubmit(form, async (data) => {
      try {
        const { data: done } = await api.post(`/payments/${payment.id}/confirm`, { code: data.get("code") });
        doneStep(done);
      } catch (error) {
        // Платёж закрыт (отклонён или уже завершён) — начинаем заново.
        if (error.status === 402 || error.status === 409) cardStep(error.message);
        else {
          form.elements.code.value = "";
          throw error;
        }
      }
    });

    show(
      2,
      "Подтвердите оплату",
      testBanner(),
      h(
        "div",
        { class: "checkout-grid" },
        h(
          "div",
          { class: "bank" },
          h("p", { class: "bank-head" }, icon("lock"), "Учебный банк: проверка операции"),
          h("dl", { class: "facts" }, h("dt", {}, "Сумма"), h("dd", {}, formatMoney(payment.amount)), h("dt", {}, "Карта"), h("dd", {}, `${payment.cardBrand} •••• ${payment.cardLast4}`)),
          h("p", {}, `Код из 6 цифр отправлен на ${payment.sentTo}.`),
          payment.emailSent === false ? h("p", { class: "notice" }, "Письмо отправить не удалось. Запросите код ещё раз через минуту.") : "",
          mailboxHint(config) || "",
          form,
          h("p", {}, resendButton(() => api.post(`/payments/${payment.id}/resend`))),
          h("button", { type: "button", class: "link-button", onclick: () => cardStep() }, "Изменить карту")
        ),
        summary(order)
      )
    );
  }

  function doneStep(payment) {
    show(
      3,
      "Оплата прошла",
      h(
        "div",
        { class: "success" },
        h("span", { class: "success-mark" }, icon("check", 44)),
        h("p", { class: "price price-large" }, formatMoney(payment.amount)),
        h("p", {}, `Чек № ${payment.receiptNumber}. Копию отправили на ${getUser().email}.`),
        h("div", { class: "button-row" }, h("a", { class: "button button-marker", href: "#/learn" }, "Начать учиться"), h("a", { class: "button button-ghost", href: `#/receipt/${payment.id}` }, "Открыть чек"))
      )
    );
  }

  cardStep();
  return root;
}

export async function receiptPage({ params }) {
  const { data: payment } = await api.get(`/payments/${params.id}`);
  const refunded = payment.status === "refunded";

  if (payment.status !== "succeeded" && !refunded) {
    return h("div", { class: "wrap narrow" }, emptyState("Чека нет", "Этот платёж не был завершён.", { href: "#/orders", label: "Мои заявки" }, "card"));
  }

  return h(
    "div",
    { class: "wrap narrow" },
    h(
      "article",
      { class: "receipt" },
      h("h1", {}, `Чек № ${payment.receiptNumber}`),
      h("p", { class: `status status-${refunded ? "cancelled" : "paid"}` }, refunded ? "Платёж возвращён" : "Оплачено"),
      h(
        "dl",
        { class: "facts" },
        h("dt", {}, "Дата"), h("dd", {}, formatDateTime(payment.paidAt)),
        h("dt", {}, "Плательщик"), h("dd", {}, `${payment.payer.name}, ${payment.payer.email}`),
        h("dt", {}, "Способ"), h("dd", {}, `${payment.cardBrand} •••• ${payment.cardLast4}`),
        h("dt", {}, "Заявка"), h("dd", {}, `№ ${payment.order.id}`)
      ),
      h("ul", { class: "summary-items" }, payment.order.items.map((item) => h("li", {}, h("span", {}, item.title), h("span", { class: "price" }, formatMoney(item.price))))),
      h("p", { class: "summary-total" }, h("span", {}, "Итого"), h("strong", { class: "price price-large" }, formatMoney(payment.amount))),
      h("p", { class: "hint" }, "Тестовый платёж учебного проекта «Конспект». Не является фискальным чеком.")
    ),
    h("div", { class: "button-row no-print" }, h("button", { type: "button", class: "button", onclick: () => window.print() }, "Распечатать"), h("a", { class: "button button-ghost", href: "#/orders" }, "Мои заявки"))
  );
}
