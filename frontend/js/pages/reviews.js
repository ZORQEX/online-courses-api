import { api } from "../api.js";
import { avatar, stars } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { getUser, isAdmin } from "../session.js";
import { actionButton, confirmDialog, field, formError, formatDate, formatRating, handleSubmit, reviewCount, toast } from "../ui.js";

const PAGE_SIZE = 5;
const WORDS = ["", "Ужасно", "Плохо", "Нормально", "Хорошо", "Отлично"];

// Выбор оценки: пять кнопок-звёзд. Значение лежит в скрытом поле, чтобы форма отправляла его как обычное.
function ratingPicker(initial) {
  const input = h("input", { type: "hidden", name: "rating", value: initial ? String(initial) : "" });
  const label = h("span", { class: "rating-pick-label" });
  const buttons = [1, 2, 3, 4, 5].map((value) =>
    h(
      "button",
      {
        type: "button",
        class: "star-button",
        role: "radio",
        "aria-label": `${value} из 5: ${WORDS[value]}`,
        onclick() {
          input.value = String(value);
          paint();
        }
      },
      icon("star", 30)
    )
  );

  function paint() {
    const value = Number(input.value) || 0;
    buttons.forEach((button, index) => {
      button.classList.toggle("is-on", index < value);
      button.setAttribute("aria-checked", String(index + 1 === value));
    });
    label.textContent = value ? WORDS[value] : "Выберите оценку";
  }

  paint();
  return h("div", { class: "rating-pick" }, h("div", { class: "star-row", role: "radiogroup", "aria-label": "Оценка курса" }, buttons), label, input);
}

function summary(meta) {
  const total = meta.count || 0;
  return h(
    "div",
    { class: "review-summary" },
    h(
      "div",
      { class: "review-score" },
      h("strong", {}, total ? formatRating(meta.average) : "—"),
      stars(meta.average, 20),
      h("span", { class: "hint" }, total ? reviewCount(total) : "Пока без отзывов")
    ),
    h(
      "ul",
      { class: "review-bars", "aria-label": "Сколько студентов поставили каждую оценку" },
      [5, 4, 3, 2, 1].map((value) => {
        const votes = meta.distribution[value] ?? 0;
        return h(
          "li",
          {},
          h("span", {}, `${value}`),
          h("span", { class: "bar", "aria-hidden": "true" }, h("span", { style: `width: ${total ? (votes / total) * 100 : 0}%` })),
          h("b", {}, String(votes))
        );
      })
    )
  );
}

function reviewItem(review, onDelete) {
  return h(
    "li",
    { class: `review${review.own ? " is-own" : ""}` },
    avatar(review.author, 40),
    h(
      "div",
      { class: "review-body" },
      h(
        "div",
        { class: "review-head" },
        h("b", {}, review.author.name),
        review.own && h("span", { class: "pill" }, "Ваш отзыв"),
        stars(review.rating, 14),
        h("time", { datetime: review.createdAt }, formatDate(review.createdAt))
      ),
      review.comment && h("p", {}, review.comment),
      isAdmin() && actionButton("Удалить отзыв", () => onDelete(review), { class: "button-ghost button-small is-danger" })
    )
  );
}

// Раздел «Отзывы студентов»: сводка, форма для записанных студентов и список. onChange получает свежую сводку.
export function reviewsSection(course, onChange) {
  const section = h("section", { class: "reviews", id: "reviews" });
  const items = [];
  let page = 1;

  async function moderate(review) {
    if (!(await confirmDialog("Удалить отзыв студента? Рейтинг курса пересчитается.", "Удалить"))) return;
    await api.delete(`/reviews/${review.id}`);
    toast("Отзыв удалён");
    await load();
  }

  function ownBlock(own) {
    const user = getUser();
    if (!user) {
      return h("p", { class: "review-note" }, h("a", { href: `#/login?next=/courses/${course.id}` }, "Войдите"), " и запишитесь на курс, чтобы оставить отзыв.");
    }
    if (!own.meta.canReview) {
      return isAdmin() ? null : h("p", { class: "review-note" }, "Оставить отзыв можно после записи на курс.");
    }

    const review = own.data;
    const picker = ratingPicker(review?.rating);
    const form = h(
      "form",
      { class: "review-form" },
      h("h3", {}, review ? "Ваш отзыв" : "Оцените курс"),
      h("div", { class: "field" }, picker, h("p", { class: "field-error", "data-for": "rating" })),
      field("Комментарий (необязательно)", h("textarea", { name: "comment", rows: "3", maxlength: "1000", placeholder: "Что понравилось, чего не хватило, кому подойдёт курс" }, review?.comment ?? "")),
      formError(),
      h(
        "div",
        { class: "button-row" },
        h("button", { type: "submit", class: "button button-marker" }, review ? "Сохранить отзыв" : "Опубликовать отзыв"),
        review &&
          actionButton("Удалить", async () => {
            if (!(await confirmDialog("Удалить ваш отзыв?", "Удалить"))) return;
            await api.delete(`/courses/${course.id}/reviews/my`);
            toast("Отзыв удалён");
            await load();
          }, { class: "button-ghost is-danger" })
      )
    );

    handleSubmit(form, async (data) => {
      const rating = Number(data.get("rating"));
      if (!rating) throw Object.assign(new Error("Выберите оценку"), { details: [{ field: "rating", message: "Поставьте от 1 до 5 звёзд" }] });
      await api.put(`/courses/${course.id}/reviews/my`, { rating, comment: String(data.get("comment")).trim() });
      toast(review ? "Отзыв обновлён" : "Спасибо за отзыв!");
      await load();
    });
    return form;
  }

  async function load({ more = false } = {}) {
    if (!more) {
      page = 1;
      items.length = 0;
    }
    const user = getUser();
    const [list, own] = await Promise.all([
      api.get(`/courses/${course.id}/reviews?limit=${PAGE_SIZE}&page=${page}`),
      user ? api.get(`/courses/${course.id}/reviews/my`) : null
    ]);
    items.push(...list.data);
    onChange?.(list.meta);

    section.replaceChildren(
      ...[
        h("h2", {}, "Отзывы студентов"),
        summary(list.meta),
        ownBlock(own),
        items.length > 0 && h("ul", { class: "review-list" }, items.map((review) => reviewItem(review, moderate))),
        page < list.meta.totalPages &&
          h("button", {
            type: "button",
            class: "button button-ghost",
            async onclick(event) {
              event.currentTarget.disabled = true;
              page += 1;
              await load({ more: true }).catch((error) => toast(error.message, "error"));
            }
          }, "Показать ещё")
      ].filter(Boolean)
    );
  }

  section.append(h("h2", {}, "Отзывы студентов"), h("p", { class: "hint" }, "Загрузка отзывов…"));
  load().catch((error) => section.replaceChildren(h("h2", {}, "Отзывы студентов"), h("p", { class: "hint" }, error.message)));
  return section;
}
