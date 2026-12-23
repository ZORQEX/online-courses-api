import { api } from "../api.js";
import { courseCard } from "../components.js";
import { h } from "../dom.js";
import { getUser } from "../session.js";
import { LEVELS, courseCount, emptyState } from "../ui.js";
import { searchForm } from "./home.js";

const FILTERS = ["search", "categoryId", "level", "minPrice", "maxPrice", "sort", "page"];
const SORTS = {
  newest: "Сначала новые",
  rating: "Лучше оценённые",
  price_asc: "Сначала дешёвые",
  price_desc: "Сначала дорогие",
  title: "По названию"
};
// Готовые диапазоны понятнее двух числовых полей.
const PRICES = [
  ["", "Любая цена", {}],
  ["free", "Бесплатные", { maxPrice: "0" }],
  ["cheap", "До 30 000 ₸", { minPrice: "1", maxPrice: "30000" }],
  ["rich", "Дороже 30 000 ₸", { minPrice: "30001" }]
];

const toHash = (params) => (params.size ? `#/catalog?${params}` : "#/catalog");

export async function catalogPage({ query }) {
  const params = new URLSearchParams();
  for (const name of FILTERS) {
    if (query.get(name)) params.set(name, query.get(name));
  }

  const [{ data: categories }, result, mine] = await Promise.all([
    api.get("/categories"),
    api.get(`/courses?${params}`).catch((error) => ({ error })),
    getUser() ? api.get("/enrollments/my") : { data: [] }
  ]);
  const enrolled = new Set(mine.data.map((item) => item.course.id));

  // Любое изменение фильтра возвращает на первую страницу.
  const withChanges = (changes) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    return toHash(next);
  };
  const apply = (changes) => (window.location.hash = withChanges(changes));

  const chip = (label, value) => {
    const active = (params.get("categoryId") ?? "") === value;
    return h("li", {}, h("a", { href: withChanges({ categoryId: value }), "aria-current": active ? "true" : null }, label));
  };

  const select = (name, label, options, current, onchange) =>
    h(
      "label",
      { class: "filter" },
      h("span", {}, label),
      h(
        "select",
        { name, onchange: (event) => onchange(event.target.value) },
        options.map(([value, text]) => h("option", { value, selected: current === value }, text))
      )
    );

  const price = PRICES.find(
    ([, , range]) => (range.minPrice ?? "") === (params.get("minPrice") ?? "") && (range.maxPrice ?? "") === (params.get("maxPrice") ?? "")
  )?.[0] ?? "";

  let results;
  if (result.error) {
    results = emptyState("Фильтр не применён", result.error.details.map((d) => d.message).join(". ") || result.error.message, {
      href: "#/catalog",
      label: "Сбросить фильтры"
    }, "search");
  } else if (result.data.length === 0) {
    results = emptyState("Ничего не нашлось", "Измените запрос или уберите часть фильтров.", { href: "#/catalog", label: "Показать все курсы" }, "search");
  } else {
    results = h("ul", { class: "cards" }, result.data.map((course) => courseCard(course, enrolled.has(course.id))));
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
    { class: "wrap catalog" },
    h("h1", {}, "Курсы"),
    searchForm(params.get("search") ?? "", (search) => apply({ search })),
    h("ul", { class: "chips", "aria-label": "Направления" }, chip("Все", ""), categories.map((c) => chip(c.name, String(c.id)))),
    h(
      "div",
      { class: "filters" },
      select("level", "Уровень", [["", "Любой"], ...Object.entries(LEVELS)], params.get("level") ?? "", (level) => apply({ level })),
      select("price", "Цена", PRICES.map(([value, text]) => [value, text]), price, (value) => {
        const range = PRICES.find(([key]) => key === value)[2];
        apply({ minPrice: range.minPrice, maxPrice: range.maxPrice });
      }),
      select("sort", "Порядок", Object.entries(SORTS), params.get("sort") ?? "newest", (sort) => apply({ sort }))
    ),
    !result.error &&
      h(
        "p",
        { class: "found", role: "status" },
        `Найдено: ${courseCount(result.meta.total)}`,
        params.size > 0 && h("a", { href: "#/catalog" }, "Сбросить всё")
      ),
    results,
    !result.error && pager()
  );
}
