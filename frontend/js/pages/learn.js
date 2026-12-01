import { api, assetUrl } from "../api.js";
import { avatar, progressBar } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { emptyState, statusBadge } from "../ui.js";

export async function myCoursesPage() {
  const { data: enrollments } = await api.get("/enrollments/my");

  const row = ({ course, order, progress, nextLessonId, certificateCode }) => {
    let actions;
    if (order.status !== "paid") {
      actions = [h("a", { class: "button button-marker", href: `#/pay/${order.id}` }, "Оплатить")];
    } else if (certificateCode) {
      actions = [
        h("a", { class: "button button-marker", href: `#/certificate/${certificateCode}` }, icon("award"), "Сертификат"),
        h("a", { class: "button button-ghost", href: `#/courses/${course.id}` }, "Повторить")
      ];
    } else {
      actions = [
        nextLessonId
          ? h("a", { class: "button", href: `#/lessons/${nextLessonId}` }, icon("play"), progress.completed ? "Продолжить" : "Начать")
          : h("span", { class: "hint" }, "Уроки скоро появятся")
      ];
    }

    return h(
      "li",
      { class: "study" },
      h("a", { href: `#/courses/${course.id}`, tabindex: "-1", "aria-hidden": "true" }, h("img", { src: assetUrl(course.coverUrl), alt: "", width: 640, height: 400 })),
      h(
        "div",
        { class: "study-body" },
        h("h2", {}, h("a", { href: `#/courses/${course.id}` }, course.title)),
        course.author && h("p", { class: "byline" }, avatar(course.author, 28), h("span", {}, course.author.name)),
        order.status === "paid" ? progressBar(progress) : h("p", {}, statusBadge(order.status), " Уроки откроются после оплаты."),
        h("div", { class: "button-row" }, actions)
      )
    );
  };

  return h(
    "div",
    { class: "wrap narrow-wide" },
    h("h1", {}, "Моё обучение"),
    enrollments.length === 0
      ? emptyState("Вы ещё не записаны на курсы", "Выберите курс в каталоге и оформите заявку.", { href: "#/catalog", label: "Выбрать курс" })
      : h("ul", { class: "studies" }, enrollments.map(row))
  );
}
