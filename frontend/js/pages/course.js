import { api, assetUrl } from "../api.js";
import { addToCart, inCart } from "../cart.js";
import { avatar, progressBar, ratingLine } from "../components.js";
import { h } from "../dom.js";
import { icon } from "../icons.js";
import { getUser, isAdmin } from "../session.js";
import { LEVELS, formatPrice, lessonCount, plural, toast } from "../ui.js";
import { reviewsSection } from "./reviews.js";

export async function coursePage({ params }) {
  const [{ data: course }, mine] = await Promise.all([
    api.get(`/courses/${params.id}`),
    getUser() ? api.get("/enrollments/my") : { data: [] }
  ]);

  const enrollment = mine.data.find((item) => item.course.id === course.id);
  const paid = enrollment?.order.status === "paid";
  const canRead = isAdmin() || paid;
  const done = paid
    ? new Set((await api.get(`/courses/${course.id}/lessons`)).data.filter((l) => l.completed).map((l) => l.id))
    : new Set();

  const minutes = course.lessons.reduce((sum, lesson) => sum + lesson.durationMinutes, 0);
  const tasks = course.lessons.filter((lesson) => lesson.hasTask).length;
  const quizzes = course.lessons.filter((lesson) => lesson.hasQuiz).length;

  // Рейтинг в шапке ведёт к отзывам и обновляется, когда студент меняет свой отзыв.
  const headRating = h("button", {
    type: "button",
    class: "rating-link",
    title: "Перейти к отзывам",
    onclick: () => document.getElementById("reviews")?.scrollIntoView({ behavior: "smooth" })
  });
  const paintRating = (data) => headRating.replaceChildren(ratingLine(data, 18));
  paintRating(course);

  const purchase = h("div", { class: "buy-actions" });
  const mobileBar = h("div", { class: "buy-bar" });

  // Кнопка зависит от состояния: в корзине, ждёт оплаты, открыт или пройден.
  const action = () => {
    if (paid && enrollment.certificateCode) {
      return h("a", { class: "button button-wide", href: `#/certificate/${enrollment.certificateCode}` }, "Открыть сертификат");
    }
    if (paid) {
      return enrollment.nextLessonId
        ? h("a", { class: "button button-wide", href: `#/lessons/${enrollment.nextLessonId}` }, enrollment.progress.completed ? "Продолжить" : "Начать учиться")
        : h("span", { class: "hint" }, "Уроки скоро появятся.");
    }
    if (enrollment) {
      return h("a", { class: "button button-wide button-marker", href: `#/pay/${enrollment.order.id}` }, "Оплатить");
    }
    if (inCart(course.id)) {
      return h("a", { class: "button button-wide button-marker", href: "#/cart" }, "Перейти в корзину");
    }
    return h(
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
      course.price === 0 ? "Записаться бесплатно" : "Добавить в корзину"
    );
  };

  const paint = () => {
    purchase.replaceChildren(action());
    mobileBar.replaceChildren(
      h("strong", { class: "price" }, paid ? "Курс открыт" : formatPrice(course.price)),
      action()
    );
  };
  paint();

  const includes = [
    ["book", `${lessonCount(course.lessons.length)} с примерами`],
    tasks && ["pencil", plural(tasks, "практическое задание", "практических задания", "практических заданий")],
    quizzes && ["quiz", plural(quizzes, "мини-тест", "мини-теста", "мини-тестов")],
    ["award", "Сертификат после всех уроков"]
  ].filter(Boolean);

  return h(
    "div",
    { class: "course" },
    h(
      "section",
      { class: "course-top" },
      h(
        "div",
        { class: "wrap course-grid" },
        h(
          "div",
          { class: "course-head" },
          h("p", { class: "crumbs" }, h("a", { href: "#/catalog" }, "Курсы"), h("a", { href: `#/catalog?categoryId=${course.category.id}` }, course.category.name)),
          h("h1", {}, course.title),
          h("p", { class: "lead" }, course.description),
          h(
            "p",
            { class: "pills" },
            h("span", { class: "pill" }, `${LEVELS[course.level]} уровень`),
            h("span", { class: "pill" }, lessonCount(course.lessons.length)),
            h("span", { class: "pill" }, plural(minutes, "минута", "минуты", "минут")),
            course.isPublished === false && h("span", { class: "flag" }, "Черновик")
          ),
          headRating,
          course.author &&
            h("a", { class: "byline byline-large", href: `#/authors/${course.author.id}` }, avatar(course.author, 48), h("span", {}, h("b", {}, course.author.name), h("small", {}, course.author.headline)))
        )
      )
    ),
    h(
      "div",
      { class: "wrap course-grid course-content" },
      h(
        "aside",
        { class: "buy" },
        h("img", { src: assetUrl(course.coverUrl), alt: `Обложка курса «${course.title}»`, width: 640, height: 400 }),
        h(
          "div",
          { class: "buy-body" },
          h("strong", { class: "price price-large" }, formatPrice(course.price)),
          enrollment && paid && progressBar(enrollment.progress),
          purchase,
          enrollment && !paid && h("p", { class: "hint" }, "Вы записаны. Уроки откроются сразу после оплаты."),
          h("ul", { class: "includes" }, includes.map(([name, text]) => h("li", {}, icon(name), text))),
          course.price > 0 && !paid && h("p", { class: "hint" }, "Оплата картой с подтверждением кодом из письма."),
          isAdmin() && h("a", { class: "button button-ghost button-wide", href: `#/admin/courses/${course.id}` }, "Редактировать курс")
        )
      ),
      h(
        "div",
        { class: "course-program" },
        course.outcomes?.length > 0 &&
          h("section", {}, h("h2", {}, "Чему вы научитесь"), h("ul", { class: "outcomes" }, course.outcomes.map((text) => h("li", {}, icon("check"), text)))),
        course.project && h("section", { class: "project-note" }, h("h2", {}, "Что вы соберёте к концу курса"), h("p", {}, course.project)),
        h(
          "section",
          {},
          h("h2", {}, "Программа курса"),
          course.lessons.length === 0
            ? h("p", {}, "Уроки пока не добавлены.")
            : h(
                "ol",
                { class: "syllabus" },
                course.lessons.map((lesson) =>
                  h(
                    "li",
                    { class: done.has(lesson.id) ? "is-done" : "" },
                    h("span", { class: "syllabus-number" }, done.has(lesson.id) ? icon("check", 18) : String(lesson.position)),
                    h(
                      "span",
                      { class: "syllabus-title" },
                      canRead ? h("a", { href: `#/lessons/${lesson.id}` }, lesson.title) : h("span", {}, lesson.title),
                      h(
                        "small",
                        {},
                        h("span", {}, `${lesson.durationMinutes} мин`),
                        lesson.hasTask && h("span", {}, "практика"),
                        lesson.hasQuiz && h("span", {}, "мини-тест")
                      )
                    ),
                    !canRead && h("span", { class: "syllabus-lock", title: "Откроется после оплаты" }, icon("lock", 18))
                  )
                )
              )
        ),
        reviewsSection(course, (meta) => paintRating({ ratingAvg: meta.average, ratingCount: meta.count })),
        course.author &&
          h(
            "section",
            { class: "author-block" },
            h("h2", {}, "Автор курса"),
            h("div", { class: "author-row" }, avatar(course.author, 72), h("div", {}, h("h3", {}, h("a", { href: `#/authors/${course.author.id}` }, course.author.name)), h("p", { class: "hint" }, course.author.headline))),
            h("p", {}, course.author.bio),
            course.author.quote && h("blockquote", {}, course.author.quote)
          )
      )
    ),
    mobileBar
  );
}
