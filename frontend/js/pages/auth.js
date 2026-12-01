import { api, getConfig } from "../api.js";
import { h } from "../dom.js";
import { startSession } from "../session.js";
import { codeField, field, formError, handleSubmit, mailboxHint, passwordField, resendButton, toast } from "../ui.js";

// Email и адрес возврата переживают переходы между страницами входа, но не попадают в адресную строку.
const PENDING = "konspekt.pending";
const readPending = () => {
  try {
    return JSON.parse(sessionStorage.getItem(PENDING)) ?? {};
  } catch {
    return {};
  }
};
const savePending = (data) => sessionStorage.setItem(PENDING, JSON.stringify(data));

// Переход только по внутренним адресам приложения.
const safeNext = (next) => (next && next.startsWith("/") && !/^\/(login|register|verify|forgot)/.test(next) ? next : "/");

function enter(data, next) {
  startSession(data.accessToken, data.user);
  sessionStorage.removeItem(PENDING);
  toast(`Здравствуйте, ${data.user.name}`);
  window.location.hash = `#${safeNext(next)}`;
}

const emailInput = (value = "") => h("input", { name: "email", type: "email", autocomplete: "username", inputmode: "email", required: true, value });

const card = (title, intro, ...content) =>
  h("div", { class: "auth" }, h("div", { class: "auth-card" }, h("h1", {}, title), intro && h("p", { class: "hint" }, intro), content));

export function loginPage({ query }) {
  const next = query.get("next") ?? readPending().next;
  const form = h(
    "form",
    { class: "form" },
    field("Email", emailInput(readPending().email)),
    passwordField("Пароль", "current-password"),
    h("p", { class: "form-aside" }, h("a", { href: "#/forgot" }, "Забыли пароль?")),
    formError(),
    h("button", { type: "submit", class: "button button-wide" }, "Войти")
  );

  handleSubmit(form, async (data) => {
    const email = data.get("email").trim();
    try {
      const { data: session } = await api.post("/auth/login", { email, password: data.get("password") });
      enter(session, next);
    } catch (error) {
      if (error.code !== "EMAIL_NOT_VERIFIED") throw error;
      savePending({ email, next });
      toast("Подтвердите почту: мы отправили код");
      window.location.hash = "#/verify";
    }
  });

  return card(
    "Вход",
    null,
    query.get("reason") === "expired" && h("p", { class: "notice" }, "Сеанс закончился. Войдите ещё раз, чтобы продолжить."),
    query.get("reason") === "auth" && h("p", { class: "notice" }, "Эта страница доступна после входа."),
    form,
    h("p", { class: "auth-switch" }, "Впервые здесь? ", h("a", { href: next ? `#/register?next=${encodeURIComponent(next)}` : "#/register" }, "Создайте аккаунт"))
  );
}

export function registerPage({ query }) {
  const next = query.get("next");
  const form = h(
    "form",
    { class: "form" },
    field("Имя", h("input", { name: "name", type: "text", autocomplete: "name", required: true }), "Это имя появится в сертификате."),
    field("Email", emailInput(), "Пришлём на него код подтверждения."),
    passwordField("Пароль", "new-password", "Не короче 8 символов, с буквой и цифрой."),
    formError(),
    h("button", { type: "submit", class: "button button-wide" }, "Получить код")
  );

  handleSubmit(form, async (data) => {
    const email = data.get("email").trim();
    let user;
    try {
      ({ data: user } = await api.post("/auth/register", {
        name: data.get("name"),
        email,
        password: data.get("password")
      }));
    } catch (error) {
      if (error.status !== 409) throw error;
      savePending({ email, next });
      throw new Error(`${error.message}. Войдите: если почта ещё не подтверждена, пришлём новый код. Не помните пароль — нажмите «Забыли пароль?» на странице входа.`);
    }
    savePending({ email: user.email, next, sent: user.emailSent });
    window.location.hash = "#/verify";
  });

  return card("Регистрация", null, form, h("p", { class: "auth-switch" }, "Уже есть аккаунт? ", h("a", { href: "#/login" }, "Войдите")));
}

export async function verifyPage() {
  const pending = readPending();
  if (!pending.email) {
    window.location.hash = "#/login";
    return h("div");
  }
  const config = await getConfig();

  const form = h("form", { class: "form" });
  form.append(
    codeField(() => form.requestSubmit()),
    formError(),
    h("button", { type: "submit", class: "button button-wide" }, "Подтвердить почту")
  );
  handleSubmit(form, async (data) => {
    const { data: session } = await api.post("/auth/verify", { email: pending.email, code: data.get("code") });
    enter(session, pending.next);
  });

  return card(
    "Проверьте почту",
    `Мы отправили код из 6 цифр на ${pending.email}. Он действует 10 минут.`,
    pending.sent === false && h("p", { class: "notice" }, "Письмо отправить не удалось. Запросите код ещё раз через минуту."),
    mailboxHint(config),
    form,
    h("p", {}, resendButton(() => api.post("/auth/resend", { email: pending.email }))),
    h("p", { class: "auth-switch" }, "Ошиблись в адресе? ", h("a", { href: "#/register" }, "Зарегистрируйтесь заново"))
  );
}

export async function forgotPage() {
  const config = await getConfig();
  const holder = h("div");

  function askEmail() {
    const form = h(
      "form",
      { class: "form" },
      field("Email", emailInput(readPending().email)),
      formError(),
      h("button", { type: "submit", class: "button button-wide" }, "Получить код")
    );
    handleSubmit(form, async (data) => {
      const email = data.get("email").trim();
      await api.post("/auth/password/forgot", { email });
      askCode(email);
    });
    holder.replaceChildren(h("p", { class: "hint" }, "Укажите email аккаунта — пришлём код для нового пароля."), form);
  }

  function askCode(email) {
    const form = h(
      "form",
      { class: "form" },
      codeField(),
      passwordField("Новый пароль", "new-password", "Не короче 8 символов, с буквой и цифрой."),
      formError(),
      h("button", { type: "submit", class: "button button-wide" }, "Сохранить пароль и войти")
    );
    handleSubmit(form, async (data) => {
      const { data: session } = await api.post("/auth/password/reset", { email, code: data.get("code"), password: data.get("password") });
      enter(session, "/");
    });
    holder.replaceChildren(
      ...[
        h("p", { class: "hint" }, `Если ${email} зарегистрирован, код уже отправлен.`),
        mailboxHint(config),
        form,
        h("p", {}, resendButton(() => api.post("/auth/password/forgot", { email })))
      ].filter(Boolean)
    );
  }

  askEmail();
  return card("Восстановление пароля", null, holder, h("p", { class: "auth-switch" }, h("a", { href: "#/login" }, "Вернуться ко входу")));
}
