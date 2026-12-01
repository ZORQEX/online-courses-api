import { api, assetUrl } from "../api.js";
import { avatar } from "../components.js";
import { h } from "../dom.js";
import { LEVELS, emptyState, formatPrice } from "../ui.js";

export async function authorPage({ params }) {
  const { data: author } = await api.get(`/authors/${params.id}`);

  return h(
    "div",
    { class: "wrap narrow" },
    h("div", { class: "author-row author-hero" }, avatar(author, 96), h("div", {}, h("h1", {}, author.name), h("p", { class: "hint" }, author.headline))),
    h("p", { class: "lead" }, author.bio),
    author.quote && h("blockquote", {}, author.quote),
    h("h2", {}, "Курсы автора"),
    author.courses.length === 0
      ? emptyState("Пока нет курсов", "Загляните позже.", { href: "#/catalog", label: "Все курсы" })
      : h(
          "ul",
          { class: "lines" },
          author.courses.map((course) =>
            h(
              "li",
              { class: "line" },
              h("img", { src: assetUrl(course.coverUrl), alt: "", width: 96, height: 60 }),
              h("div", { class: "line-body" }, h("a", { href: `#/courses/${course.id}` }, course.title), h("p", { class: "hint" }, `${LEVELS[course.level]} уровень`)),
              h("strong", { class: "price" }, formatPrice(course.price))
            )
          )
        )
  );
}
