import { api, assetUrl } from "../api.js";
import { addToCart, inCart } from "../cart.js";
import { h } from "../dom.js";
import { getUser, isAdmin } from "../session.js";
import { LEVELS, formatPrice, lessonCount, plural, toast } from "../ui.js";

export async function coursePage({ params }) {
  const [{ data: course }, mine] = await Promise.all([
    api.get(`/courses/${params.id}`),
    getUser() ? api.get("/enrollments/my") : { data: [] }
  ]);

  const enrollment = mine.data.find((item) => item.course.id === course.id);
  const canRead = isAdmin() || enrollment?.order.status === "paid";
  const minutes = course.lessons.reduce((sum, lesson) => sum + lesson.durationMinutes, 0);

  const purchase = h("div", { class: "buy" });

  const paint = () => {
    let action;
    let note = "";

    if (enrollment?.order.status === "paid") {
      action = h("a", { class: "button button-wide", href: `#/lessons/${course.lessons[0]?.id}` }, "Начать учиться");
      note = "Курс открыт: заявка оплачена.";
      if (course.lessons.length === 0) action = null;
    } else if (enrollment) {
      action = h("a", { class: "button button-wide", href: "#/orders" }, "Открыть мои заявки");
      note = "Вы записаны. Уроки откроются после подтверждения оплаты.";
    } else if (inCart(course.id)) {
      action = h("a", { class: "button button-wide", href: "#/cart" }, "Перейти в корзину");
    } else {
      action = h(
        "button",
        {
          type: "button",
          class: "button button-wide",
          onclick() {
            addToCart(course.id);
            toast("Курс добавлен в корзину");
            paint();
          }
        },
        "В корзину"
      );
    }

    purchase.replaceChildren(
      ...[
        h("strong", { class: "price price-large" }, formatPrice(course.price)),
        action,
        note && h("p", { class: "hint" }, note),
        isAdmin() && h("a", { class: "button button-ghost button-wide", href: `#/admin/courses/${course.id}` }, "Редактировать курс")
      ].filter(Boolean)
    );
  };
  paint();

  return h(
    "div",
    { class: "wrap course" },
    h("p", { class: "back" }, h("a", { href: "#/" }, "Все курсы")),
    h(
      "div",
      { class: "course-grid" },
      h(
        "header",
        { class: "course-head" },
        h("h1", {}, course.title),
        h(
          "p",
          { class: "meta" },
          h("a", { href: `#/?categoryId=${course.category.id}` }, course.category.name),
          h("span", {}, `${LEVELS[course.level]} уровень`),
          h("span", {}, lessonCount(course.lessons.length)),
          h("span", {}, plural(minutes, "минута", "минуты", "минут")),
          course.isPublished === false && h("span", { class: "tile-flag" }, "Черновик")
        ),
        h("p", { class: "lead" }, course.description)
      ),
      h(
        "div",
        { class: "course-side" },
        h("img", { class: "course-cover", src: assetUrl(course.coverUrl), alt: `Обложка курса «${course.title}»`, width: 640, height: 400 }),
        purchase
      ),
      h(
        "section",
        { class: "course-program" },
        h("h2", {}, "Программа курса"),
        course.lessons.length === 0
          ? h("p", {}, "Уроки пока не добавлены.")
          : h(
              "ol",
              { class: "syllabus" },
              course.lessons.map((lesson) =>
                h(
                  "li",
                  {},
                  h("span", { class: "syllabus-number" }, String(lesson.position)),
                  canRead
                    ? h("a", { href: `#/lessons/${lesson.id}` }, lesson.title)
                    : h("span", {}, lesson.title),
                  h("span", { class: "syllabus-time" }, `${lesson.durationMinutes} мин`)
                )
              )
            )
      )
    )
  );
}
