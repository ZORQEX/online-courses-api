import { assetUrl } from "./api.js";
import { addToCart, inCart } from "./cart.js";
import { h } from "./dom.js";
import { LEVELS, formatPrice, lessonCount, toast } from "./ui.js";

export function avatar(person, size = 40) {
  if (person?.avatarUrl) {
    return h("img", { class: "avatar", src: assetUrl(person.avatarUrl), alt: "", width: size, height: size });
  }
  const initials = (person?.name ?? "?").split(/\s+/).slice(0, 2).map((word) => word[0]).join("");
  return h("span", { class: `avatar avatar-text avatar-${size}`, "aria-hidden": "true" }, initials.toUpperCase());
}

export function progressBar(progress, label = true) {
  const bar = h("progress", { max: "100", value: String(progress.percent), "aria-label": "Пройдено курса" });
  return h(
    "div",
    { class: "progress" },
    bar,
    label && h("span", {}, `${progress.completed} из ${progress.total}, ${progress.percent}%`)
  );
}

function cartButton(course) {
  const button = h("button", { type: "button", class: "button button-small" });

  const paint = () => {
    const added = inCart(course.id);
    button.textContent = added ? "В корзине" : "В корзину";
    button.classList.toggle("is-added", added);
  };

  button.addEventListener("click", () => {
    if (inCart(course.id)) {
      window.location.hash = "#/cart";
      return;
    }
    addToCart(course.id);
    paint();
    toast(`Курс «${course.title}» добавлен в корзину`);
  });

  paint();
  return button;
}

export function courseCard(course, enrolled) {
  const link = `#/courses/${course.id}`;

  return h(
    "li",
    { class: "card" },
    h(
      "a",
      { class: "card-cover", href: link, tabindex: "-1", "aria-hidden": "true" },
      h("img", { src: assetUrl(course.coverUrl), alt: "", loading: "lazy", width: 640, height: 400 }),
      course.isPublished === false && h("span", { class: "flag" }, "Черновик")
    ),
    h(
      "div",
      { class: "card-body" },
      h("h3", {}, h("a", { href: link }, course.title)),
      course.author &&
        h("a", { class: "byline", href: `#/authors/${course.author.id}` }, avatar(course.author, 28), h("span", {}, course.author.name)),
      course.project && h("p", { class: "card-project" }, h("b", {}, "Соберёте: "), course.project),
      h(
        "p",
        { class: "pills" },
        h("span", { class: `pill level-${course.level}` }, LEVELS[course.level]),
        h("span", { class: "pill" }, lessonCount(course._count.lessons))
      ),
      h(
        "div",
        { class: "card-foot" },
        h("strong", { class: "price" }, formatPrice(course.price)),
        enrolled ? h("a", { class: "button button-small button-ghost", href: "#/learn" }, "Вы записаны") : cartButton(course)
      )
    )
  );
}

// Шаги оформления: настоящая последовательность, поэтому пронумерована.
export function checkoutSteps(current) {
  return h(
    "ol",
    { class: "steps", "aria-label": "Шаги оформления" },
    ["Корзина", "Карта", "Код из письма", "Готово"].map((label, index) =>
      h(
        "li",
        { class: index < current ? "is-done" : index === current ? "is-current" : "", "aria-current": index === current ? "step" : null },
        h("span", {}, String(index + 1)),
        label
      )
    )
  );
}

// Текст урока: абзацы и блоки кода между строками ```. Всё вставляется только как текст.
export function richText(content) {
  return content.split(/^```.*$/m).map((part, index) => {
    if (index % 2 === 1) return h("pre", {}, h("code", {}, part.replace(/^\n|\n$/g, "")));
    return part
      .split(/\n{2,}/)
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text) => h("p", {}, text));
  });
}
