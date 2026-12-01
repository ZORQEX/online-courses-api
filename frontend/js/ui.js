import { h } from "./dom.js";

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

export const formatPrice = (value) => (value === 0 ? "Бесплатно" : `${money.format(value)} ₸`);

export const formatDate = (value) =>
  new Date(value).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });

export function plural(count, one, few, many) {
  const tens = count % 100;
  const units = count % 10;
  if (tens > 10 && tens < 20) return `${count} ${many}`;
  if (units === 1) return `${count} ${one}`;
  if (units > 1 && units < 5) return `${count} ${few}`;
  return `${count} ${many}`;
}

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

export function emptyState(title, text, link) {
  return h(
    "div",
    { class: "empty" },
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
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    form.querySelector(".form-error").textContent = "";

    try {
      await action(new FormData(form));
    } catch (error) {
      showFormError(form, error);
    } finally {
      button.disabled = false;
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
        try {
          await action();
        } catch (error) {
          toast(error.message, "error");
        } finally {
          button.disabled = false;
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
