import { api, assetUrl } from "../api.js";
import { avatar, courseCard } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { getUser } from "../session.js";
import { courseCount } from "../ui.js";

export function searchForm(value = "", onSearch) {
  return h(
    "form",
    {
      class: "search",
      role: "search",
      onsubmit(event) {
        event.preventDefault();
        const text = event.target.elements.search.value.trim();
        if (onSearch) onSearch(text);
        else window.location.hash = text ? `#/catalog?search=${encodeURIComponent(text)}` : "#/catalog";
      }
    },
    h("span", { class: "search-icon" }, icon("search")),
    h("input", { type: "search", name: "search", maxlength: "100", placeholder: "Что хотите изучить?", "aria-label": "Поиск по курсам", value }),
    h("button", { type: "submit", class: "button button-marker" }, "Найти")
  );
}

const STEPS = [
  ["cart", "Выберите курсы", "Программа, автор и итоговый проект видны до покупки."],
  ["card", "Оплатите картой", "Подтвердите платёж кодом из письма. Бесплатные курсы открываются сразу."],
  ["award", "Учитесь и получите сертификат", "Пример, практика и мини-тест в каждом уроке."]
];

export async function homePage() {
  const [{ data: courses }, { data: categories }, { data: authors }, mine] = await Promise.all([
    api.get("/courses?limit=6&sort=newest"),
    api.get("/categories"),
    api.get("/authors"),
    getUser() ? api.get("/enrollments/my") : { data: [] }
  ]);

  const enrolled = new Set(mine.data.map((item) => item.course.id));
  const total = categories.reduce((sum, category) => sum + category._count.courses, 0);
  const current = mine.data.find((item) => item.order.status === "paid" && item.progress.percent < 100);
  const speaker = authors.find((author) => author.quote);

  return h(
    "div",
    {},
    h(
      "section",
      { class: "hero" },
      h(
        "div",
        { class: "wrap hero-inner" },
        h(
          "div",
          { class: "hero-text" },
          h("h1", {}, "Курсы, после которых остаётся готовый проект"),
          h("p", {}, "В каждом уроке есть пример, практика, совет автора и мини-тест. Пройдите все уроки и получите сертификат."),
          searchForm(),
          h(
            "ul",
            { class: "chips chips-dark" },
            categories
              .filter((category) => category._count.courses > 0)
              .map((category) => h("li", {}, h("a", { href: `#/catalog?categoryId=${category.id}` }, category.name)))
          )
        ),
        h(
          "div",
          { class: "hero-art", "aria-hidden": "true" },
          courses.slice(0, 3).map((course, index) => h("img", { class: `stack stack-${index + 1}`, src: assetUrl(course.coverUrl), alt: "", width: 640, height: 400 })),
          speaker &&
            h("figure", { class: "sticky-note" }, h("blockquote", {}, speaker.quote), h("figcaption", {}, speaker.name))
        )
      )
    ),
    current &&
      h(
        "section",
        { class: "wrap resume" },
        h("img", { src: assetUrl(current.course.coverUrl), alt: "", width: 96, height: 60 }),
        h("div", {}, h("p", { class: "hint" }, `Вы прошли ${current.progress.percent}%`), h("strong", {}, current.course.title)),
        h("a", { class: "button", href: `#/lessons/${current.nextLessonId}` }, "Продолжить урок")
      ),
    h(
      "section",
      { class: "wrap section" },
      h("h2", {}, "Как проходит обучение"),
      h(
        "ol",
        { class: "how" },
        STEPS.map(([name, title, text], index) =>
          h("li", {}, h("span", { class: "how-icon" }, icon(name, 26)), h("h3", {}, `${index + 1}. ${title}`), h("p", {}, text))
        )
      )
    ),
    h(
      "section",
      { class: "wrap section" },
      h("div", { class: "section-head" }, h("h2", {}, "Новые курсы"), h("a", { href: "#/catalog" }, `Смотреть все: ${courseCount(total)}`)),
      h("ul", { class: "cards" }, courses.map((course) => courseCard(course, enrolled.has(course.id))))
    ),
    h(
      "section",
      { class: "band" },
      h(
        "div",
        { class: "wrap section" },
        h("h2", {}, "Кто преподаёт"),
        h(
          "ul",
          { class: "people" },
          authors.map((author) =>
            h(
              "li",
              {},
              h(
                "a",
                { href: `#/authors/${author.id}` },
                avatar(author, 72),
                h("strong", {}, author.name),
                h("span", {}, author.headline),
                h("small", {}, courseCount(author._count.courses))
              )
            )
          )
        )
      )
    )
  );
}
