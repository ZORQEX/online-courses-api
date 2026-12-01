import { api } from "./api.js";
import { getCart, onCartChange } from "./cart.js";
import { h } from "./dom.js";
import {
  adminCategoriesPage,
  adminCourseEditPage,
  adminCoursesPage,
  adminOrdersPage
} from "./pages/admin.js";
import { loginPage, registerPage } from "./pages/auth.js";
import { cartPage } from "./pages/cart.js";
import { catalogPage } from "./pages/catalog.js";
import { coursePage } from "./pages/course.js";
import { lessonPage, myCoursesPage } from "./pages/learn.js";
import { ordersPage } from "./pages/orders.js";
import { endSession, getToken, getUser, isAdmin, onSessionChange, updateUser } from "./session.js";
import { emptyState, toast } from "./ui.js";

// access: "auth" — нужен вход, "admin" — нужна роль администратора.
// Это только удобство интерфейса: настоящие права проверяет сервер.
const ROUTES = [
  { pattern: "/", page: catalogPage, title: "Каталог" },
  { pattern: "/courses/:id", page: coursePage, title: "Курс" },
  { pattern: "/login", page: loginPage, title: "Вход" },
  { pattern: "/register", page: registerPage, title: "Регистрация" },
  { pattern: "/cart", page: cartPage, title: "Корзина" },
  { pattern: "/orders", page: ordersPage, title: "Мои заявки", access: "auth" },
  { pattern: "/learn", page: myCoursesPage, title: "Мои курсы", access: "auth" },
  { pattern: "/lessons/:id", page: lessonPage, title: "Урок", access: "auth" },
  { pattern: "/admin", page: adminCoursesPage, title: "Управление", access: "admin" },
  { pattern: "/admin/courses", page: adminCoursesPage, title: "Управление курсами", access: "admin" },
  { pattern: "/admin/courses/:id", page: adminCourseEditPage, title: "Редактирование курса", access: "admin" },
  { pattern: "/admin/orders", page: adminOrdersPage, title: "Заявки", access: "admin" },
  { pattern: "/admin/categories", page: adminCategoriesPage, title: "Направления", access: "admin" }
];

const main = document.getElementById("main");
const nav = document.getElementById("nav");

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

  const link = (href, label, extra) =>
    h(
      "a",
      {
        href: `#${href}`,
        "aria-current": (href === "/" ? path === "/" : path.startsWith(href)) ? "page" : null
      },
      label,
      extra
    );

  nav.replaceChildren(
    ...[
      link("/", "Каталог"),
      user && link("/learn", "Мои курсы"),
      user && link("/orders", "Мои заявки"),
      isAdmin() && link("/admin", "Управление"),
      link("/cart", "Корзина", count > 0 && h("span", { class: "badge" }, String(count))),
      user
        ? h(
            "button",
            {
              type: "button",
              class: "nav-button",
              title: `${user.name} (${user.email})`,
              onclick() {
                endSession();
                toast("Вы вышли из учётной записи");
                window.location.hash = "#/";
                render();
              }
            },
            "Выйти"
          )
        : link("/login", "Войти")
    ].filter(Boolean)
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
    h("div", { class: "wrap narrow" }, emptyState(title, text, { href: "#/", label: "В каталог" }));

  if (!found) {
    show(message("Страницы нет", "Проверьте адрес или откройте каталог."), "Страницы нет");
    return;
  }

  const { route, params } = found;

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
