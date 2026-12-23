import { h } from "./dom.js";
import { icon } from "./icons.js";

export const LEVELS = {
  beginner: "Начальный",
  intermediate: "Средний",
  advanced: "Продвинутый"
};

export const ORDER_STATUS = {
  new: "Ожидает оплаты",
  paid: "Оплачена",
  cancelled: "Отменена"
};

const money = new Intl.NumberFormat("ru-RU");

export const formatMoney = (value) => `${money.format(value)} ₸`;
export const formatPrice = (value) => (value === 0 ? "Бесплатно" : formatMoney(value));

export const formatDate = (value) =>
  new Date(value).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });

export const formatDateTime = (value) =>
  new Date(value).toLocaleString("ru-RU", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function plural(count, one, few, many) {
  const tens = count % 100;
  const units = count % 10;
  if (tens > 10 && tens < 20) return `${count} ${many}`;
  if (units === 1) return `${count} ${one}`;
  if (units > 1 && units < 5) return `${count} ${few}`;
  return `${count} ${many}`;
}

// Оценка с запятой: 4,7. Целое число остаётся с одним знаком — 5,0, чтобы столбец не прыгал.
export const formatRating = (value) => value.toFixed(1).replace(".", ",");
export const reviewCount = (count) => plural(count, "отзыв", "отзыва", "отзывов");
export const lessonCount = (count) => plural(count, "урок", "урока", "уроков");
export const courseCount = (count) => plural(count, "курс", "курса", "курсов");

export const statusBadge = (status) =>
  h("span", { class: `status status-${status}` }, ORDER_STATUS[status]);

let toastTimer;

export function toast(message, type = "ok") {
  const box = document.getElementById("toast");
  box.textContent = message;
  box.className = `toast is-visible is-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.className = "toast"), 4500);
}

export function emptyState(title, text, link, iconName = "book") {
  return h(
    "div",
    { class: "empty" },
    h("span", { class: "empty-icon" }, icon(iconName, 28)),
    h("h2", {}, title),
    h("p", {}, text),
    link && h("a", { class: "button", href: link.href }, link.label)
  );
}

export function field(label, control, hint) {
  const id = control.id || `f-${control.name}`;
  control.id = id;

  return h(
    "div",
    { class: "field" },
    h("label", { for: id }, label),
    control,
    hint && h("p", { class: "hint" }, hint),
    h("p", { class: "field-error", "data-for": control.name })
  );
}

export function passwordField(label, autocomplete, hint) {
  const input = h("input", { name: "password", type: "password", autocomplete, required: true, id: "f-password" });
  const toggle = h(
    "button",
    {
      type: "button",
      class: "peek",
      "aria-pressed": "false",
      onclick() {
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        toggle.textContent = show ? "Скрыть" : "Показать";
        toggle.setAttribute("aria-pressed", String(show));
      }
    },
    "Показать"
  );

  return h(
    "div",
    { class: "field" },
    h("label", { for: "f-password" }, label),
    h("div", { class: "with-button" }, input, toggle),
    hint && h("p", { class: "hint" }, hint),
    h("p", { class: "field-error", "data-for": "password" })
  );
}

// Поле шестизначного кода: телефон предлагает цифровую клавиатуру и код из письма.
export function codeField(onComplete) {
  const input = h("input", {
    name: "code",
    class: "code-input",
    inputmode: "numeric",
    autocomplete: "one-time-code",
    maxlength: "6",
    placeholder: "••••••",
    required: true,
    "aria-label": "Код из письма, 6 цифр",
    oninput() {
      input.value = input.value.replace(/\D/g, "").slice(0, 6);
      if (input.value.length === 6) onComplete?.();
    }
  });

  return h("div", { class: "field" }, input, h("p", { class: "field-error", "data-for": "code" }));
}

// Кнопка повторной отправки с обратным отсчётом.
export function resendButton(action, seconds = 60) {
  const button = h("button", { type: "button", class: "link-button" });
  let timer;

  function wait() {
    let left = seconds;
    button.disabled = true;
    const tick = () => {
      button.textContent = left > 0 ? `Отправить ещё раз через ${left} с` : "Отправить код ещё раз";
      button.disabled = left > 0;
      if (left <= 0 || !button.isConnected && left < seconds - 2) clearInterval(timer);
      left -= 1;
    };
    clearInterval(timer);
    tick();
    timer = setInterval(tick, 1000);
  }

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await action();
      toast("Код отправлен ещё раз");
      wait();
    } catch (error) {
      toast(error.message, "error");
      button.disabled = false;
    }
  });

  wait();
  return button;
}

export const mailboxHint = (config) =>
  config.mailPreviewUrl &&
  h(
    "p",
    { class: "local-mail" },
    icon("mail"),
    h("span", {}, "Это локальный запуск: письмо лежит в ", h("a", { href: config.mailPreviewUrl, target: "_blank", rel: "noopener" }, "почтовом ящике на этом компьютере"), ".")
  );

// Показывает ошибки сервера у соответствующих полей и общим сообщением.
export function showFormError(form, error) {
  const summary = form.querySelector(".form-error");

  for (const node of form.querySelectorAll(".field-error")) node.textContent = "";
  for (const control of form.elements) control.removeAttribute("aria-invalid");

  let unmatched = false;
  for (const { field: name, message } of error.details ?? []) {
    const node = form.querySelector(`.field-error[data-for="${name}"]`);
    if (!node) {
      unmatched = true;
      continue;
    }
    node.textContent = message;
    form.elements.namedItem(name)?.setAttribute("aria-invalid", "true");
  }

  const hasFieldErrors = error.details?.length > 0 && !unmatched;
  summary.textContent = hasFieldErrors
    ? "Исправьте отмеченные поля."
    : [error.message, ...(error.details ?? []).map((item) => item.message)].join(". ");
}

export const formError = () => h("p", { class: "form-error", role: "alert" });

// Отправка формы: блокирует кнопку на время запроса и показывает ошибки.
export function handleSubmit(form, action) {
  form.noValidate = true;
  let busy = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    button.classList.add("is-busy");
    form.querySelector(".form-error").textContent = "";

    try {
      await action(new FormData(form));
    } catch (error) {
      showFormError(form, error);
    } finally {
      busy = false;
      button.disabled = false;
      button.classList.remove("is-busy");
    }
  });
}

// Действие по кнопке с защитой от двойного нажатия.
export function actionButton(label, action, props = {}) {
  return h(
    "button",
    {
      type: "button",
      ...props,
      class: `button ${props.class ?? ""}`,
      async onclick(event) {
        const button = event.currentTarget;
        button.disabled = true;
        button.classList.add("is-busy");
        try {
          await action();
        } catch (error) {
          toast(error.message, "error");
        } finally {
          button.disabled = false;
          button.classList.remove("is-busy");
        }
      }
    },
    label
  );
}

// Подтверждение опасного действия в собственном диалоге страницы.
export function confirmDialog(message, confirmLabel) {
  return new Promise((resolve) => {
    const dialog = h(
      "dialog",
      { class: "dialog" },
      h("p", {}, message),
      h(
        "form",
        { method: "dialog", class: "dialog-actions" },
        h("button", { class: "button button-ghost", value: "no" }, "Оставить"),
        h("button", { class: "button button-danger", value: "yes" }, confirmLabel)
      )
    );

    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "yes");
      dialog.remove();
    });

    document.body.append(dialog);
    dialog.showModal();
  });
}
