import { api } from "../api.js";
import { h } from "../dom.js";
import { startSession } from "../session.js";
import { field, formError, handleSubmit, toast } from "../ui.js";

// Переход только по внутренним адресам приложения.
function nextAddress(query) {
  const next = query.get("next");
  return next && next.startsWith("/") && !next.startsWith("/login") ? `#${next}` : "#/";
}

async function signIn(email, password, query) {
  const { data } = await api.post("/auth/login", { email, password });
  startSession(data.accessToken, data.user);
  toast(`Здравствуйте, ${data.user.name}`);
  window.location.hash = nextAddress(query);
}

const input = (name, type, autocomplete) => h("input", { name, type, autocomplete, required: true });

export function loginPage({ query }) {
  const form = h(
    "form",
    { class: "panel form" },
    field("Email", input("email", "email", "username")),
    field("Пароль", input("password", "password", "current-password")),
    formError(),
    h("button", { type: "submit", class: "button button-wide" }, "Войти")
  );

  handleSubmit(form, (data) => signIn(data.get("email"), data.get("password"), query));

  const next = query.get("next");

  return h(
    "div",
    { class: "wrap narrow" },
    h("h1", {}, "Вход"),
    query.get("reason") === "expired" &&
      h("p", { class: "notice" }, "Сеанс закончился. Войдите ещё раз, чтобы продолжить."),
    query.get("reason") === "auth" && h("p", { class: "notice" }, "Эта страница доступна после входа."),
    form,
    h(
      "p",
      {},
      "Нет учётной записи? ",
      h("a", { href: next ? `#/register?next=${encodeURIComponent(next)}` : "#/register" }, "Зарегистрируйтесь")
    )
  );
}

export function registerPage({ query }) {
  const form = h(
    "form",
    { class: "panel form" },
    field("Имя", input("name", "text", "name")),
    field("Email", input("email", "email", "username")),
    field("Пароль", input("password", "password", "new-password"), "Не короче 8 символов, с буквой и цифрой."),
    formError(),
    h("button", { type: "submit", class: "button button-wide" }, "Зарегистрироваться")
  );

  handleSubmit(form, async (data) => {
    const email = data.get("email");
    const password = data.get("password");
    await api.post("/auth/register", { name: data.get("name"), email, password });
    await signIn(email, password, query);
  });

  return h(
    "div",
    { class: "wrap narrow" },
    h("h1", {}, "Регистрация"),
    form,
    h("p", {}, "Уже регистрировались? ", h("a", { href: "#/login" }, "Войдите"))
  );
}
