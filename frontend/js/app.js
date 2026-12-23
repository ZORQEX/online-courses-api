import { api } from "./api.js";
import { getCart, onCartChange } from "./cart.js";
import { avatar } from "./components.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import {
  adminAuthorsPage,
  adminCategoriesPage,
  adminCourseEditPage,
  adminCoursesPage,
  adminOrdersPage
} from "./pages/admin.js";
import { authorPage } from "./pages/author.js";
import { forgotPage, loginPage, registerPage, verifyPage } from "./pages/auth.js";
import { cartPage } from "./pages/cart.js";
import { catalogPage } from "./pages/catalog.js";
import { certificatePage } from "./pages/certificate.js";
import { coursePage } from "./pages/course.js";
import { homePage } from "./pages/home.js";
import { myCoursesPage } from "./pages/learn.js";
import { lessonPage } from "./pages/lesson.js";
import { ordersPage } from "./pages/orders.js";
import { payPage, receiptPage } from "./pages/pay.js";
import { profilePage } from "./pages/profile.js";
import { getToken, getUser, isAdmin, onSessionChange, updateUser } from "./session.js";
import { setupThemeToggle } from "./theme.js";
import { emptyState } from "./ui.js";

// access: "auth" — нужен вход, "admin" — нужна роль администратора.
// Это только удобство интерфейса: настоящие права проверяет сервер.
const ROUTES = [
  { pattern: "/", page: homePage, title: "Онлайн-курсы" },
  { pattern: "/catalog", page: catalogPage, title: "Курсы" },
  { pattern: "/courses/:id", page: coursePage, title: "Курс" },
  { pattern: "/authors/:id", page: authorPage, title: "Автор" },
  { pattern: "/login", page: loginPage, title: "Вход" },
  { pattern: "/register", page: registerPage, title: "Регистрация" },
  { pattern: "/verify", page: verifyPage, title: "Подтверждение почты" },
  { pattern: "/forgot", page: forgotPage, title: "Восстановление пароля" },
  { pattern: "/cart", page: cartPage, title: "Корзина" },
  { pattern: "/pay/:id", page: payPage, title: "Оплата", access: "auth" },
  { pattern: "/receipt/:id", page: receiptPage, title: "Чек", access: "auth" },
  { pattern: "/orders", page: ordersPage, title: "Мои заявки", access: "auth" },
  { pattern: "/learn", page: myCoursesPage, title: "Моё обучение", access: "auth" },
  { pattern: "/lessons/:id", page: lessonPage, title: "Урок", access: "auth" },
  { pattern: "/certificate/:code", page: certificatePage, title: "Сертификат" },
  { pattern: "/profile", page: profilePage, title: "Профиль", access: "auth" },
  { pattern: "/admin", page: adminCoursesPage, title: "Управление", access: "admin" },
  { pattern: "/admin/courses", page: adminCoursesPage, title: "Управление курсами", access: "admin" },
  { pattern: "/admin/courses/:id", page: adminCourseEditPage, title: "Редактирование курса", access: "admin" },
  { pattern: "/admin/orders", page: adminOrdersPage, title: "Заявки", access: "admin" },
  { pattern: "/admin/authors", page: adminAuthorsPage, title: "Авторы", access: "admin" },
  { pattern: "/admin/categories", page: adminCategoriesPage, title: "Направления", access: "admin" }
];

const main = document.getElementById("main");
const nav = document.getElementById("nav");
const tabbar = document.getElementById("tabbar");
setupThemeToggle(document.getElementById("theme-slot"));

function match(path) {
  const parts = path.split("/").filter(Boolean);

  for (const route of ROUTES) {
    const expected = route.pattern.split("/").filter(Boolean);
    if (expected.length !== parts.length) continue;

    const params = {};
    const ok = expected.every((segment, index) => {
      if (!segment.startsWith(":")) return segment === parts[index];
      params[segment.slice(1)] = encodeURIComponent(parts[index]);
      return true;
    });
    if (ok) return { route, params };
  }

  return null;
}

function currentLocation() {
  const [path, search = ""] = (window.location.hash.slice(1) || "/").split("?");
  return { path, query: new URLSearchParams(search) };
}

function renderNav() {
  const { path } = currentLocation();
  const user = getUser();
  const count = getCart().length;

  const isCurrent = (prefixes) =>
    prefixes.some((prefix) => (prefix === "/" ? path === "/" : path.startsWith(prefix))) ? "page" : null;
  const badge = () => count > 0 && h("span", { class: "badge" }, String(count));
  const link = (href, label, prefixes = [href], ...extra) =>
    h("a", { href: `#${href}`, "aria-current": isCurrent(prefixes) }, label, extra);

  nav.replaceChildren(
    ...[
      link("/catalog", "Курсы", ["/catalog", "/courses"]),
      user && link("/learn", "Моё обучение", ["/learn", "/lessons"]),
      user && link("/orders", "Заявки"),
      isAdmin() && link("/admin", "Управление"),
      h("a", { class: "nav-cart", href: "#/cart", "aria-current": isCurrent(["/cart", "/pay"]), "aria-label": `Корзина: ${count}` }, icon("cart", 22), badge()),
      user
        ? h("a", { class: "nav-user", href: "#/profile", "aria-current": isCurrent(["/profile"]), title: user.email }, avatar(user, 32), h("span", {}, user.name.split(" ")[0]))
        : h("a", { class: "button button-small", href: "#/login" }, "Войти")
    ].filter(Boolean)
  );

  // Нижние вкладки на телефоне: главные разделы под большим пальцем.
  const tab = (href, name, label, prefixes = [href], extra) =>
    h("a", { href: `#${href}`, "aria-current": isCurrent(prefixes) }, h("span", {}, icon(name, 22), extra), label);

  tabbar.replaceChildren(
    tab("/", "home", "Главная"),
    tab("/catalog", "grid", "Курсы", ["/catalog", "/courses"]),
    tab(user ? "/learn" : "/login?next=/learn", "book", "Учёба", ["/learn", "/lessons"]),
    tab("/cart", "cart", "Корзина", ["/cart", "/pay"], badge()),
    user
      ? tab("/profile", "user", "Профиль", ["/profile", "/orders", "/admin"])
      : tab("/login", "user", "Войти", ["/login", "/register", "/verify"])
  );
}

// Номер отрисовки: ответ, пришедший после перехода на другую страницу, игнорируется.
let renderId = 0;

async function render({ keepScroll = false } = {}) {
  const id = ++renderId;
  const { path, query } = currentLocation();
  const found = match(path);
  renderNav();

  const show = (node, title) => {
    if (id !== renderId) return;
    main.replaceChildren(node);
    main.removeAttribute("aria-busy");
    document.title = `${title} — Конспект`;
    if (!keepScroll) window.scrollTo(0, 0);
  };

  const message = (title, text) =>
    h("div", { class: "wrap narrow" }, emptyState(title, text, { href: "#/catalog", label: "К курсам" }, "search"));

  if (!found) {
    show(message("Страницы нет", "Проверьте адрес или откройте каталог."), "Страницы нет");
    return;
  }

  const { route, params } = found;
  document.body.dataset.page = route.pattern.split("/")[1] || "home";

  if (route.access && !getToken()) {
    window.location.hash = `#/login?reason=auth&next=${encodeURIComponent(path)}`;
    return;
  }

  if (route.access === "admin" && !isAdmin()) {
    show(message("Недостаточно прав", "Этот раздел открыт только администратору."), "Нет доступа");
    return;
  }

  main.setAttribute("aria-busy", "true");

  try {
    const node = await route.page({ params, query, refresh: () => render({ keepScroll: true }) });
    show(node, route.title);
  } catch (error) {
    const titles = { 403: "Нет доступа", 404: "Не найдено" };
    show(message(titles[error.status] ?? "Страница не загрузилась", error.message), route.title);
  }
}

window.addEventListener("hashchange", () => render());
onSessionChange(renderNav);
onCartChange(renderNav);

// Сохранённый токен проверяется при открытии: просроченный завершит сеанс.
if (getToken()) {
  api.get("/auth/me").then(({ data }) => updateUser(data), () => {});
}

render();
