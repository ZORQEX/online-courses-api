import { api, assetUrl } from "../api.js";
import { addToCart, inCart } from "../cart.js";
import { h } from "../dom.js";
import { LEVELS, courseCount, emptyState, formatPrice, lessonCount, toast } from "../ui.js";

const FILTERS = ["search", "categoryId", "level", "minPrice", "maxPrice", "sort", "page"];
const SORTS = {
  newest: "Сначала новые",
  price_asc: "Сначала дешёвые",
  price_desc: "Сначала дорогие",
  title: "По названию"
};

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

export function courseTile(course) {
  const link = `#/courses/${course.id}`;

  return h(
    "li",
    { class: "tile" },
    h(
      "a",
      { class: "tile-cover", href: link, tabindex: "-1", "aria-hidden": "true" },
      h("img", { src: assetUrl(course.coverUrl), alt: "", loading: "lazy", width: 640, height: 400 }),
      course.isPublished === false && h("span", { class: "tile-flag" }, "Черновик")
    ),
    h("h3", {}, h("a", { href: link }, course.title)),
    h(
      "p",
      { class: "meta" },
      h("span", {}, course.category.name),
      h("span", {}, LEVELS[course.level]),
      h("span", {}, lessonCount(course._count.lessons))
    ),
    h(
      "div",
      { class: "tile-foot" },
      h("strong", { class: "price" }, formatPrice(course.price)),
      cartButton(course)
    )
  );
}

function toHash(params) {
  const query = params.toString();
  return query ? `#/?${query}` : "#/";
}

export async function catalogPage({ query }) {
  const params = new URLSearchParams();
  for (const name of FILTERS) {
    if (query.get(name)) params.set(name, query.get(name));
  }

  const [{ data: categories }, result] = await Promise.all([
    api.get("/categories"),
    api.get(`/courses?${params}`).catch((error) => ({ error }))
  ]);

  // Любое изменение фильтра возвращает на первую страницу.
  const apply = (changes) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    window.location.hash = toHash(next);
  };

  const select = (name, label, options) =>
    h(
      "label",
      { class: "filter" },
      h("span", {}, label),
      h(
        "select",
        { name, onchange: (event) => apply({ [name]: event.target.value }) },
        options.map(([value, text]) =>
          h("option", { value, selected: (params.get(name) ?? "") === String(value) }, text)
        )
      )
    );

  const priceInput = (name, label) =>
    h(
      "label",
      { class: "filter" },
      h("span", {}, label),
      h("input", {
        name,
        type: "number",
        min: "0",
        step: "1000",
        inputmode: "numeric",
        value: params.get(name) ?? "",
        onchange: (event) => apply({ [name]: event.target.value })
      })
    );

  const searchForm = h(
    "form",
    {
      class: "search",
      role: "search",
      onsubmit(event) {
        event.preventDefault();
        apply({ search: event.target.elements.search.value.trim() });
      }
    },
    h("input", {
      type: "search",
      name: "search",
      maxlength: "100",
      placeholder: "Например, SQL или дизайн",
      "aria-label": "Поиск по курсам",
      value: params.get("search") ?? ""
    }),
    h("button", { type: "submit", class: "button" }, "Найти")
  );

  const filtersActive = ["categoryId", "level", "minPrice", "maxPrice"].filter((n) => params.has(n)).length;

  const filters = h(
    "details",
    { class: "filters", open: window.matchMedia("(min-width: 880px)").matches || filtersActive > 0 },
    h("summary", {}, filtersActive ? `Фильтры (${filtersActive})` : "Фильтры"),
    h(
      "div",
      { class: "filters-body" },
      select("categoryId", "Направление", [
        ["", "Все направления"],
        ...categories.map((c) => [c.id, `${c.name} (${c._count.courses})`])
      ]),
      select("level", "Уровень", [["", "Любой уровень"], ...Object.entries(LEVELS)]),
      priceInput("minPrice", "Цена от, ₸"),
      priceInput("maxPrice", "Цена до, ₸"),
      params.size > 0 && h("a", { class: "reset", href: "#/" }, "Сбросить всё")
    )
  );

  let results;
  if (result.error) {
    results = emptyState("Фильтр не применён", result.error.details.map((d) => d.message).join(". ") || result.error.message, {
      href: "#/",
      label: "Сбросить фильтры"
    });
  } else if (result.data.length === 0) {
    results = emptyState("Ничего не нашлось", "Измените запрос или уберите часть фильтров.", {
      href: "#/",
      label: "Показать все курсы"
    });
  } else {
    results = h("ul", { class: "tiles" }, result.data.map(courseTile));
  }

  const pager = () => {
    const { page, totalPages } = result.meta;
    if (totalPages <= 1) return null;

    const link = (number, label, disabled) => {
      const next = new URLSearchParams(params);
      next.set("page", number);
      return disabled
        ? h("span", { class: "button button-ghost", "aria-disabled": "true" }, label)
        : h("a", { class: "button button-ghost", href: toHash(next) }, label);
    };

    return h(
      "nav",
      { class: "pager", "aria-label": "Страницы каталога" },
      link(page - 1, "Назад", page <= 1),
      h("span", {}, `Страница ${page} из ${totalPages}`),
      link(page + 1, "Дальше", page >= totalPages)
    );
  };

  return h(
    "div",
    {},
    h(
      "section",
      { class: "hero" },
      h(
        "div",
        { class: "wrap" },
        h("h1", {}, "Курсы с понятной программой"),
        h("p", {}, "Откройте программу по урокам, выберите курсы и оформите одну заявку."),
        searchForm
      )
    ),
    h(
      "div",
      { class: "wrap catalog" },
      filters,
      h(
        "section",
        { "aria-label": "Список курсов" },
        !result.error &&
          h(
            "div",
            { class: "toolbar" },
            h("h2", {}, `Найдено: ${courseCount(result.meta.total)}`),
            select("sort", "Порядок", Object.entries(SORTS))
          ),
        results,
        !result.error && pager()
      )
    )
  );
}
