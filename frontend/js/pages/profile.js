import { avatar } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { endSession, getUser, isAdmin } from "../session.js";
import { toast } from "../ui.js";

export function signOut() {
  endSession();
  toast("Вы вышли из учётной записи");
  window.location.hash = "#/";
}

export function profilePage() {
  const user = getUser();
  const link = (href, name, text) => h("li", {}, h("a", { href }, icon(name), text));

  return h(
    "div",
    { class: "wrap narrow" },
    h("div", { class: "author-row author-hero" }, avatar(user, 72), h("div", {}, h("h1", {}, user.name), h("p", { class: "hint" }, user.email))),
    h(
      "ul",
      { class: "menu" },
      link("#/learn", "book", "Моё обучение"),
      link("#/orders", "card", "Мои заявки и чеки"),
      link("#/catalog", "grid", "Все курсы"),
      isAdmin() && link("#/admin", "pencil", "Управление")
    ),
    h("button", { type: "button", class: "button button-ghost button-wide", onclick: signOut }, "Выйти")
  );
}
