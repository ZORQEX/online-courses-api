import { api } from "../api.js";
import { h } from "../dom.js";
import { formatDate, lessonCount, plural, toast } from "../ui.js";

export async function certificatePage({ params }) {
  const { data } = await api.get(`/certificates/${params.code}`);
  const link = `${window.location.origin}${window.location.pathname}#/certificate/${data.code}`;
  const hours = Math.max(1, Math.round(data.minutes / 60));

  return h(
    "div",
    { class: "wrap certificate-page" },
    h(
      "article",
      { class: "certificate" },
      h("p", { class: "certificate-brand" }, "Конспект"),
      h("h1", {}, "Сертификат о прохождении курса"),
      h("p", { class: "certificate-name" }, data.studentName),
      h("p", {}, "прошёл(-а) все уроки курса"),
      h("p", { class: "certificate-course" }, `«${data.course.title}»`),
      h("p", { class: "certificate-meta" }, h("span", {}, lessonCount(data.lessons)), h("span", {}, plural(hours, "час", "часа", "часов")), h("span", {}, formatDate(data.completedAt))),
      h(
        "div",
        { class: "certificate-foot" },
        h("div", {}, data.author && h("strong", {}, data.author.name), h("small", {}, "автор курса")),
        h("div", {}, h("strong", {}, data.code), h("small", {}, "номер для проверки"))
      ),
      h("p", { class: "hint" }, "Учебный проект: сертификат не является документом об образовании.")
    ),
    h(
      "div",
      { class: "button-row no-print" },
      h("button", { type: "button", class: "button", onclick: () => window.print() }, "Распечатать или сохранить PDF"),
      h(
        "button",
        {
          type: "button",
          class: "button button-ghost",
          async onclick() {
            try {
              await navigator.clipboard.writeText(link);
              toast("Ссылка на проверку скопирована");
            } catch {
              toast(link, "ok");
            }
          }
        },
        "Скопировать ссылку"
      )
    )
  );
}
