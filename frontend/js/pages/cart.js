import { api, assetUrl } from "../api.js";
import { getCart, removeFromCart } from "../cart.js";
import { checkoutSteps } from "../components.js";
import { h } from "../dom.js";
import { getUser } from "../session.js";
import { actionButton, courseCount, emptyState, formatPrice, toast } from "../ui.js";

export async function cartPage({ refresh }) {
  const ids = getCart();

  const loaded = await Promise.all(
    ids.map((id) =>
      api.get(`/courses/${id}`).then(
        ({ data }) => data,
        (error) => {
          if (error.status === 404) return { id, missing: true };
          throw error;
        }
      )
    )
  );

  // Удалённые и снятые с публикации курсы убираются из корзины.
  const missing = loaded.filter((course) => course.missing).map((course) => course.id);
  if (missing.length) removeFromCart(...missing);

  const mine = getUser() ? (await api.get("/enrollments/my")).data : [];
  const enrolled = new Set(mine.map((item) => item.course.id));

  const courses = loaded.filter((course) => !course.missing);
  const taken = courses.filter((course) => enrolled.has(course.id));
  const payable = courses.filter((course) => !enrolled.has(course.id));
  const total = payable.reduce((sum, course) => sum + course.price, 0);

  if (courses.length === 0) {
    return h(
      "div",
      { class: "wrap narrow" },
      h("h1", {}, "Корзина"),
      missing.length > 0 && h("p", { class: "notice" }, "Часть курсов больше недоступна и убрана из корзины."),
      emptyState("Корзина пуста", "Добавьте курсы из каталога, чтобы оформить заявку.", { href: "#/catalog", label: "Выбрать курс" }, "cart")
    );
  }

  const row = (course) =>
    h(
      "li",
      { class: "line" },
      h("img", { src: assetUrl(course.coverUrl), alt: "", width: 96, height: 60 }),
      h(
        "div",
        { class: "line-body" },
        h("a", { href: `#/courses/${course.id}` }, course.title),
        course.author && h("p", { class: "hint" }, course.author.name),
        enrolled.has(course.id) && h("p", { class: "field-error" }, "Вы уже записаны на этот курс")
      ),
      h("strong", { class: "price" }, formatPrice(course.price)),
      actionButton(
        "Убрать",
        () => {
          removeFromCart(course.id);
          refresh();
        },
        { class: "button-ghost button-small" }
      )
    );

  const checkout = getUser()
    ? actionButton(
        total === 0 ? "Записаться бесплатно" : "Перейти к оплате",
        async () => {
          const courseIds = payable.map((course) => course.id);
          const { data } = await api.post("/orders", { courseIds });
          removeFromCart(...courseIds);
          if (data.status === "paid") {
            toast("Готово: курсы уже открыты");
            window.location.hash = "#/learn";
          } else {
            window.location.hash = `#/pay/${data.id}`;
          }
        },
        { class: "button-wide button-marker", disabled: payable.length === 0 }
      )
    : h("a", { class: "button button-wide button-marker", href: "#/login?next=/cart" }, "Войти и оформить");

  return h(
    "div",
    { class: "wrap checkout" },
    checkoutSteps(0),
    h("h1", {}, "Корзина"),
    missing.length > 0 && h("p", { class: "notice" }, "Часть курсов больше недоступна и убрана из корзины."),
    h(
      "div",
      { class: "checkout-grid" },
      h("ul", { class: "lines" }, courses.map(row)),
      h(
        "aside",
        { class: "summary" },
        h("p", { class: "summary-total" }, h("span", {}, courseCount(payable.length)), h("strong", { class: "price price-large" }, formatPrice(total))),
        taken.length > 0 && h("p", { class: "hint" }, "Курсы, на которые вы уже записаны, в сумму не входят."),
        checkout,
        !getUser() && h("p", { class: "hint" }, "Нет аккаунта? Создайте его за минуту — корзина сохранится.")
      )
    )
  );
}
