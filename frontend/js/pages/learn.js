import { api, assetUrl } from "../api.js";
import { h } from "../dom.js";
import { emptyState, lessonCount, statusBadge } from "../ui.js";

export async function myCoursesPage() {
  const { data: enrollments } = await api.get("/enrollments/my");

  return h(
    "div",
    { class: "wrap" },
    h("h1", {}, "Мои курсы"),
    enrollments.length === 0
      ? emptyState("Вы ещё не записаны на курсы", "Выберите курс в каталоге и оформите заявку.", {
          href: "#/",
          label: "Выбрать курс"
        })
      : h(
          "ul",
          { class: "tiles" },
          enrollments.map(({ id, course, order }) =>
            h(
              "li",
              { class: "tile", "data-enrollment": id },
              h(
                "a",
                { class: "tile-cover", href: `#/courses/${course.id}`, tabindex: "-1", "aria-hidden": "true" },
                h("img", { src: assetUrl(course.coverUrl), alt: "", width: 640, height: 400 })
              ),
              h("h3", {}, h("a", { href: `#/courses/${course.id}` }, course.title)),
              h("p", { class: "meta" }, h("span", {}, lessonCount(course._count.lessons))),
              h(
                "div",
                { class: "tile-foot" },
                statusBadge(order.status),
                h(
                  "a",
                  { class: "button button-small", href: order.status === "paid" ? `#/courses/${course.id}` : "#/orders" },
                  order.status === "paid" ? "К урокам" : "К заявке"
                )
              )
            )
          )
        )
  );
}

export async function lessonPage({ params }) {
  const { data: lesson } = await api.get(`/lessons/${params.id}`);
  const { data: lessons } = await api.get(`/courses/${lesson.courseId}/lessons`);

  const index = lessons.findIndex((item) => item.id === lesson.id);
  const previous = lessons[index - 1];
  const next = lessons[index + 1];

  return h(
    "div",
    { class: "wrap lesson" },
    h(
      "article",
      { class: "lesson-body" },
      h("p", { class: "back" }, h("a", { href: `#/courses/${lesson.courseId}` }, lesson.course.title)),
      h("h1", {}, lesson.title),
      h("p", { class: "meta" }, h("span", {}, `Урок ${index + 1} из ${lessons.length}`), h("span", {}, `${lesson.durationMinutes} мин`)),
      h("div", { class: "reading" }, lesson.content.split(/\n{2,}/).map((text) => h("p", {}, text))),
      h(
        "nav",
        { class: "pager", "aria-label": "Соседние уроки" },
        previous ? h("a", { class: "button button-ghost", href: `#/lessons/${previous.id}` }, "Предыдущий урок") : h("span"),
        next ? h("a", { class: "button", href: `#/lessons/${next.id}` }, "Следующий урок") : h("a", { class: "button", href: "#/learn" }, "К моим курсам")
      )
    ),
    h(
      "aside",
      { class: "lesson-side" },
      h("h2", {}, "Программа"),
      h(
        "ol",
        { class: "syllabus" },
        lessons.map((item) =>
          h(
            "li",
            { "aria-current": item.id === lesson.id ? "page" : null },
            h("span", { class: "syllabus-number" }, String(item.position)),
            h("a", { href: `#/lessons/${item.id}` }, item.title)
          )
        )
      )
    )
  );
}
