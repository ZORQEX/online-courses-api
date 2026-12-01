import { api } from "../api.js";
import { avatar, progressBar, richText } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { formError, handleSubmit } from "../ui.js";

export async function lessonPage({ params }) {
  const { data: lesson } = await api.get(`/lessons/${params.id}`);
  const [{ data: lessons }, { data: course }] = await Promise.all([
    api.get(`/courses/${lesson.courseId}/lessons`),
    api.get(`/courses/${lesson.courseId}`)
  ]);

  const index = lessons.findIndex((item) => item.id === lesson.id);
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  const done = new Set(lessons.filter((item) => item.completed).map((item) => item.id));

  const progressHolder = h("div");
  const outline = h("ol", { class: "syllabus syllabus-side" });
  const after = h("div", { class: "after-lesson" });

  const paintProgress = () => {
    progressHolder.replaceChildren(
      progressBar({ completed: done.size, total: lessons.length, percent: Math.round((done.size / lessons.length) * 100) })
    );
    outline.replaceChildren(
      ...lessons.map((item) =>
        h(
          "li",
          { class: done.has(item.id) ? "is-done" : "", "aria-current": item.id === lesson.id ? "page" : null },
          h("span", { class: "syllabus-number" }, done.has(item.id) ? icon("check", 18) : String(item.position)),
          h("a", { class: "syllabus-title", href: `#/lessons/${item.id}` }, item.title)
        )
      )
    );
  };

  const nextButton = () =>
    next
      ? h("a", { class: "button", href: `#/lessons/${next.id}` }, "Следующий урок")
      : h("a", { class: "button", href: "#/learn" }, "К моим курсам");

  function success(result) {
    done.add(lesson.id);
    paintProgress();
    after.replaceChildren(
      ...[
        h("div", { class: "result result-ok", role: "status" }, h("strong", {}, "Верно, урок пройден"), result.explanation && h("p", {}, result.explanation)),
        result.certificateCode &&
          h(
            "div",
            { class: "certificate-banner" },
            icon("award", 36),
            h("div", {}, h("strong", {}, "Все уроки пройдены!"), h("p", {}, "Ваш сертификат готов и отправлен на почту.")),
            h("a", { class: "button button-marker", href: `#/certificate/${result.certificateCode}` }, "Открыть сертификат")
          ),
        h("div", { class: "button-row" }, nextButton())
      ].filter(Boolean)
    );
  }

  function quiz() {
    const form = h(
      "form",
      { class: "quiz" },
      h(
        "fieldset",
        {},
        h("legend", {}, lesson.quizQuestion),
        lesson.quizOptions.map((option, value) =>
          h("label", { class: "option" }, h("input", { type: "radio", name: "answer", value: String(value) }), h("span", {}, option))
        )
      ),
      formError(),
      h("button", { type: "submit", class: "button button-marker" }, "Проверить ответ")
    );

    handleSubmit(form, async (data) => {
      const choice = data.get("answer");
      const { data: result } = await api.post(`/lessons/${lesson.id}/answer`, choice === null ? {} : { answer: Number(choice) });
      if (result.correct) {
        form.querySelector("button").hidden = true;
        form.querySelector("fieldset").disabled = true;
        success(result);
      } else {
        after.replaceChildren(h("div", { class: "result result-no", role: "alert" }, h("strong", {}, "Пока неверно"), h("p", {}, "Перечитайте урок и выберите другой вариант.")));
      }
    });
    // Новый выбор убирает прошлое «неверно».
    form.addEventListener("change", () => after.querySelector(".result-no")?.remove());

    return h("section", { class: "block" }, h("h2", {}, icon("quiz", 24), "Проверьте себя"), lesson.completed && h("p", { class: "hint" }, "Этот урок уже пройден."), form);
  }

  function finishWithoutQuiz() {
    const form = h("form", {}, formError(), h("button", { type: "submit", class: "button button-marker" }, "Отметить урок пройденным"));
    handleSubmit(form, async () => {
      const { data: result } = await api.post(`/lessons/${lesson.id}/answer`, {});
      form.remove();
      success(result);
    });
    return h("section", { class: "block" }, lesson.completed ? h("p", { class: "hint" }, "Этот урок уже пройден.") : form);
  }

  paintProgress();

  return h(
    "div",
    { class: "wrap lesson" },
    h(
      "article",
      { class: "lesson-body" },
      h("p", { class: "crumbs" }, h("a", { href: `#/courses/${lesson.courseId}` }, lesson.course.title)),
      h("h1", {}, lesson.title),
      h("p", { class: "pills" }, h("span", { class: "pill" }, `Урок ${index + 1} из ${lessons.length}`), h("span", { class: "pill" }, `${lesson.durationMinutes} мин`)),
      h("div", { class: "reading" }, richText(lesson.content)),
      lesson.tip &&
        h("aside", { class: "tip" }, course.author && avatar(course.author, 44), h("div", {}, h("strong", {}, "Совет автора"), course.author && h("small", {}, course.author.name), h("p", {}, lesson.tip))),
      lesson.task && h("section", { class: "block task" }, h("h2", {}, icon("pencil", 24), "Практика"), h("p", {}, lesson.task)),
      lesson.quizQuestion ? quiz() : finishWithoutQuiz(),
      after,
      h(
        "nav",
        { class: "pager", "aria-label": "Соседние уроки" },
        previous ? h("a", { class: "button button-ghost", href: `#/lessons/${previous.id}` }, "Предыдущий урок") : h("span"),
        next ? h("a", { class: "button button-ghost", href: `#/lessons/${next.id}` }, "Следующий урок") : h("span")
      )
    ),
    h("aside", { class: "lesson-side" }, h("h2", {}, "Программа"), progressHolder, outline)
  );
}
