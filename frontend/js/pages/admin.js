import { api, assetUrl } from "../api.js";
import { h } from "../dom.js";
import {
  LEVELS,
  ORDER_STATUS,
  actionButton,
  confirmDialog,
  emptyState,
  field,
  formError,
  formatPrice,
  handleSubmit,
  lessonCount,
  toast
} from "../ui.js";
import { orderCard } from "./orders.js";

const TABS = [
  ["courses", "Курсы"],
  ["orders", "Заявки"],
  ["authors", "Авторы"],
  ["categories", "Направления"]
];

function adminShell(active, ...content) {
  return h(
    "div",
    { class: "wrap admin" },
    h("h1", {}, "Управление"),
    h(
      "nav",
      { class: "tabs", "aria-label": "Разделы управления" },
      TABS.map(([key, label]) =>
        h("a", { href: `#/admin/${key}`, "aria-current": key === active ? "page" : null }, label)
      )
    ),
    content
  );
}

const control = (tag, name, props = {}, ...children) => h(tag, { name, ...props }, children);

const options = (entries, current) =>
  entries.map(([value, label]) => h("option", { value, selected: String(value) === String(current) }, label));

const lines = (value) => value.split("\n").map((line) => line.trim()).filter(Boolean);

// Администратору нужен весь список: читаем его постранично.
async function allCourses() {
  const courses = [];
  for (let page = 1; ; page += 1) {
    const { data, meta } = await api.get(`/courses?limit=50&sort=title&page=${page}`);
    courses.push(...data);
    if (page >= meta.totalPages) return courses;
  }
}

export async function adminCoursesPage({ refresh }) {
  const courses = await allCourses();

  const row = (course) =>
    h(
      "li",
      { class: "line" },
      h("img", { src: assetUrl(course.coverUrl), alt: "", width: 96, height: 60 }),
      h(
        "div",
        { class: "line-body" },
        h("a", { href: `#/admin/courses/${course.id}` }, course.title),
        h(
          "p",
          { class: "meta" },
          h("span", {}, course.category.name),
          h("span", {}, formatPrice(course.price)),
          h("span", {}, lessonCount(course._count.lessons)),
          !course.isPublished && h("span", { class: "flag" }, "Черновик")
        )
      ),
      h(
        "div",
        { class: "line-actions" },
        actionButton(
          course.isPublished ? "Скрыть" : "Опубликовать",
          async () => {
            await api.patch(`/courses/${course.id}`, { isPublished: !course.isPublished });
            toast(course.isPublished ? "Курс скрыт из каталога" : "Курс опубликован");
            refresh();
          },
          { class: "button-ghost button-small" }
        ),
        actionButton(
          "Удалить",
          async () => {
            if (!(await confirmDialog(`Удалить курс «${course.title}» вместе с уроками?`, "Удалить курс"))) return;
            await api.delete(`/courses/${course.id}`);
            toast("Курс удалён");
            refresh();
          },
          { class: "button-ghost button-small is-danger" }
        )
      )
    );

  return adminShell(
    "courses",
    h("p", {}, h("a", { class: "button", href: "#/admin/courses/new" }, "Новый курс")),
    courses.length === 0
      ? emptyState("Курсов нет", "Создайте первый курс.")
      : h("ul", { class: "lines" }, courses.map(row))
  );
}

function courseForm(course, categories, authors, onSaved) {
  const form = h(
    "form",
    { class: "panel form" },
    field("Название", control("input", "title", { value: course?.title ?? "", maxlength: "150" })),
    field("Описание", control("textarea", "description", { rows: "5", maxlength: "2000" }, course?.description ?? "")),
    h(
      "div",
      { class: "form-row" },
      field("Цена, ₸", control("input", "price", { type: "number", min: "0", step: "1000", value: String(course?.price ?? 0) }), "0 — бесплатный курс."),
      field("Уровень", control("select", "level", {}, options(Object.entries(LEVELS), course?.level ?? "beginner"))),
      field("Направление", control("select", "categoryId", {}, options(categories.map((c) => [c.id, c.name]), course?.categoryId)))
    ),
    field("Автор", control("select", "authorId", {}, options([["", "Без автора"], ...authors.map((a) => [a.id, a.name])], course?.authorId ?? ""))),
    field("Чему научится студент", control("textarea", "outcomes", { rows: "4" }, (course?.outcomes ?? []).join("\n")), "Каждый навык с новой строки, не больше восьми."),
    field("Итоговый проект", control("textarea", "project", { rows: "2", maxlength: "600" }, course?.project ?? ""), "Что студент соберёт к концу курса."),
    h(
      "label",
      { class: "check" },
      h("input", { type: "checkbox", name: "isPublished", checked: course?.isPublished ?? true }),
      "Показывать в каталоге"
    ),
    formError(),
    h("button", { type: "submit", class: "button" }, course ? "Сохранить курс" : "Создать курс")
  );

  handleSubmit(form, async (data) => {
    const body = {
      title: data.get("title"),
      description: data.get("description"),
      price: data.get("price") === "" ? null : Number(data.get("price")),
      level: data.get("level"),
      categoryId: Number(data.get("categoryId")),
      authorId: data.get("authorId") ? Number(data.get("authorId")) : null,
      outcomes: lines(data.get("outcomes")),
      project: data.get("project"),
      isPublished: data.has("isPublished")
    };
    const { data: saved } = course
      ? await api.patch(`/courses/${course.id}`, body)
      : await api.post("/courses", body);
    toast(course ? "Курс сохранён" : "Курс создан");
    onSaved(saved);
  });

  return form;
}

function coverForm(course, refresh) {
  const preview = h("img", { class: "course-cover", src: assetUrl(course.coverUrl), alt: "Текущая обложка", width: 640, height: 400 });
  let previewUrl;

  const form = h(
    "form",
    { class: "panel form" },
    preview,
    field(
      "Новая обложка",
      h("input", {
        type: "file",
        name: "image",
        accept: "image/jpeg,image/png,image/webp",
        onchange(event) {
          const file = event.target.files[0];
          if (!file) return;
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          previewUrl = URL.createObjectURL(file);
          preview.src = previewUrl;
        }
      }),
      "JPEG, PNG или WebP до 2 МБ."
    ),
    formError(),
    h("button", { type: "submit", class: "button" }, "Загрузить обложку")
  );

  handleSubmit(form, async (data) => {
    const file = data.get("image");
    if (!file?.size) throw new Error("Выберите файл изображения");
    await api.upload(`/courses/${course.id}/cover`, file);
    toast("Обложка обновлена");
    refresh();
  });

  return form;
}

function lessonForm(courseId, lesson, nextPosition, done) {
  const form = h(
    "form",
    { class: "panel form" },
    h("h3", {}, lesson ? `Урок ${lesson.position}` : "Новый урок"),
    field("Название урока", control("input", "title", { value: lesson?.title ?? "", maxlength: "150" })),
    field("Текст урока", control("textarea", "content", { rows: "8" }, lesson?.content ?? ""), "Абзацы разделяйте пустой строкой, пример кода окружайте строками ```."),
    field("Практическое задание", control("textarea", "task", { rows: "3", maxlength: "1000" }, lesson?.task ?? "")),
    field("Совет автора", control("textarea", "tip", { rows: "2", maxlength: "500" }, lesson?.tip ?? "")),
    field("Вопрос мини-теста", control("input", "quizQuestion", { value: lesson?.quizQuestion ?? "", maxlength: "300" }), "Оставьте пустым, если теста нет."),
    field("Варианты ответа", control("textarea", "quizOptions", { rows: "3" }, (lesson?.quizOptions ?? []).join("\n")), "Каждый вариант с новой строки, от двух до шести."),
    h(
      "div",
      { class: "form-row" },
      field("Номер верного варианта", control("input", "quizAnswer", { type: "number", min: "1", max: "6", value: lesson?.quizAnswer === null || lesson?.quizAnswer === undefined ? "" : String(lesson.quizAnswer + 1) })),
      field("Пояснение к ответу", control("input", "quizExplanation", { value: lesson?.quizExplanation ?? "", maxlength: "500" }))
    ),
    h(
      "div",
      { class: "form-row" },
      field("Номер по порядку", control("input", "position", { type: "number", min: "1", value: String(lesson?.position ?? nextPosition) })),
      field("Длительность, мин", control("input", "durationMinutes", { type: "number", min: "1", value: String(lesson?.durationMinutes ?? 30) }))
    ),
    formError(),
    h(
      "div",
      { class: "button-row" },
      h("button", { type: "submit", class: "button" }, lesson ? "Сохранить урок" : "Добавить урок"),
      lesson && h("button", { type: "button", class: "button button-ghost", onclick: done }, "Не менять")
    )
  );

  handleSubmit(form, async (data) => {
    const body = {
      title: data.get("title"),
      content: data.get("content"),
      position: Number(data.get("position")),
      durationMinutes: Number(data.get("durationMinutes")),
      task: data.get("task"),
      tip: data.get("tip"),
      quizQuestion: data.get("quizQuestion"),
      quizOptions: lines(data.get("quizOptions")),
      quizExplanation: data.get("quizExplanation")
    };
    // Человек считает варианты с единицы, сервер — с нуля.
    if (data.get("quizAnswer")) body.quizAnswer = Number(data.get("quizAnswer")) - 1;
    if (lesson) await api.patch(`/lessons/${lesson.id}`, body);
    else await api.post(`/courses/${courseId}/lessons`, body);
    toast(lesson ? "Урок сохранён" : "Урок добавлен");
    done();
  });

  return form;
}

async function lessonsEditor(course, refresh) {
  const { data: students } = await api.get(`/courses/${course.id}/students`);
  const nextPosition = Math.max(0, ...course.lessons.map((l) => l.position)) + 1;
  const editor = h("div", {});
  const showNewForm = () => editor.replaceChildren(lessonForm(course.id, null, nextPosition, refresh));
  showNewForm();

  return [
    h("h2", {}, "Уроки"),
    h(
      "ol",
      { class: "syllabus" },
      course.lessons.map((lesson) =>
        h(
          "li",
          {},
          h("span", { class: "syllabus-number" }, String(lesson.position)),
          h("span", {}, lesson.title),
          h(
            "span",
            { class: "line-actions" },
            actionButton(
              "Изменить",
              async () => {
                const { data } = await api.get(`/lessons/${lesson.id}`);
                editor.replaceChildren(lessonForm(course.id, data, nextPosition, refresh));
                editor.scrollIntoView({ behavior: "smooth", block: "start" });
              },
              { class: "button-ghost button-small" }
            ),
            actionButton(
              "Удалить",
              async () => {
                if (!(await confirmDialog(`Удалить урок «${lesson.title}»?`, "Удалить урок"))) return;
                await api.delete(`/lessons/${lesson.id}`);
                toast("Урок удалён");
                refresh();
              },
              { class: "button-ghost button-small is-danger" }
            )
          )
        )
      )
    ),
    editor,
    h("h2", {}, "Записанные студенты"),
    students.enrollments.length === 0
      ? h("p", {}, "На курс пока никто не записан.")
      : h(
          "ul",
          { class: "students" },
          students.enrollments.map(({ user, order }) =>
            h("li", {}, h("span", {}, user.name), h("span", {}, user.email), h("span", { class: `status status-${order.status}` }, ORDER_STATUS[order.status]))
          )
        )
  ];
}

export async function adminCourseEditPage({ params, refresh }) {
  const isNew = params.id === "new";
  const [{ data: categories }, { data: authors }, loaded] = await Promise.all([
    api.get("/categories"),
    api.get("/authors"),
    isNew ? null : api.get(`/courses/${params.id}`)
  ]);
  const course = loaded?.data;

  const form = courseForm(course && { ...course, authorId: course.author?.id }, categories, authors, (saved) => {
    if (isNew) window.location.hash = `#/admin/courses/${saved.id}`;
    else refresh();
  });

  return adminShell(
    "courses",
    h("p", { class: "back" }, h("a", { href: "#/admin/courses" }, "К списку курсов")),
    h("h2", {}, isNew ? "Новый курс" : course.title),
    isNew
      ? form
      : [h("div", { class: "edit-grid" }, form, coverForm(course, refresh)), await lessonsEditor(course, refresh)]
  );
}

export async function adminOrdersPage({ query, refresh }) {
  const status = query.get("status") ?? "";
  const { data: orders } = await api.get(status ? `/orders?status=${encodeURIComponent(status)}` : "/orders");

  const setStatus = async (order, value) => {
    await api.patch(`/orders/${order.id}/status`, { status: value });
    toast(value === "paid" ? "Оплата подтверждена, уроки открыты" : "Заявка отменена");
    refresh();
  };

  const actions = (order) => [
    order.status === "new" &&
      actionButton("Подтвердить оплату", () => setStatus(order, "paid"), { class: "button-small" }),
    order.status !== "cancelled" &&
      actionButton(
        "Отменить",
        async () => {
          if (await confirmDialog(`Отменить заявку № ${order.id}?`, "Отменить заявку")) {
            await setStatus(order, "cancelled");
          }
        },
        { class: "button-ghost button-small is-danger" }
      )
  ];

  return adminShell(
    "orders",
    h(
      "label",
      { class: "filter filter-inline" },
      h("span", {}, "Статус"),
      h(
        "select",
        {
          onchange(event) {
            const value = event.target.value;
            window.location.hash = value ? `#/admin/orders?status=${value}` : "#/admin/orders";
          }
        },
        options([["", "Все"], ...Object.entries(ORDER_STATUS)], status)
      )
    ),
    orders.length === 0
      ? emptyState("Таких заявок нет", "Выберите другой статус.")
      : h(
          "ul",
          { class: "orders" },
          orders.map((order) => orderCard(order, actions(order), `${order.user.name}, ${order.user.email}`))
        )
  );
}

export async function adminCategoriesPage({ refresh }) {
  const { data: categories } = await api.get("/categories");
  const editor = h("div", {});

  const categoryForm = (category) => {
    const form = h(
      "form",
      { class: "panel form" },
      h("h3", {}, category ? "Изменение направления" : "Новое направление"),
      field("Название", control("input", "name", { value: category?.name ?? "", maxlength: "100" })),
      field("Slug", control("input", "slug", { value: category?.slug ?? "", maxlength: "100" }), "Латинские буквы, цифры и дефис: web-design."),
      field("Описание", control("textarea", "description", { rows: "3", maxlength: "500" }, category?.description ?? "")),
      formError(),
      h(
        "div",
        { class: "button-row" },
        h("button", { type: "submit", class: "button" }, category ? "Сохранить" : "Добавить направление"),
        category && h("button", { type: "button", class: "button button-ghost", onclick: refresh }, "Не менять")
      )
    );

    handleSubmit(form, async (data) => {
      const body = { name: data.get("name"), slug: data.get("slug"), description: data.get("description") };
      if (category) await api.patch(`/categories/${category.id}`, body);
      else await api.post("/categories", body);
      toast(category ? "Направление сохранено" : "Направление добавлено");
      refresh();
    });

    return form;
  };

  editor.append(categoryForm(null));

  return adminShell(
    "categories",
    h(
      "ul",
      { class: "lines" },
      categories.map((category) =>
        h(
          "li",
          { class: "line line-text" },
          h(
            "div",
            { class: "line-body" },
            h("strong", {}, category.name),
            h("p", { class: "meta" }, h("span", {}, category.slug), h("span", {}, `Курсов: ${category._count.courses}`))
          ),
          h(
            "div",
            { class: "line-actions" },
            actionButton(
              "Изменить",
              () => {
                editor.replaceChildren(categoryForm(category));
                editor.scrollIntoView({ behavior: "smooth", block: "start" });
              },
              { class: "button-ghost button-small" }
            ),
            actionButton(
              "Удалить",
              async () => {
                if (!(await confirmDialog(`Удалить направление «${category.name}»?`, "Удалить"))) return;
                await api.delete(`/categories/${category.id}`);
                toast("Направление удалено");
                refresh();
              },
              { class: "button-ghost button-small is-danger" }
            )
          )
        )
      )
    ),
    editor
  );
}

export async function adminAuthorsPage({ refresh }) {
  const { data: authors } = await api.get("/authors");
  const editor = h("div", {});

  const authorForm = (author) => {
    const form = h(
      "form",
      { class: "panel form" },
      h("h3", {}, author ? "Изменение автора" : "Новый автор"),
      field("Имя", control("input", "name", { value: author?.name ?? "", maxlength: "100" })),
      field("Чем занимается", control("input", "headline", { value: author?.headline ?? "", maxlength: "150" })),
      field("О себе", control("textarea", "bio", { rows: "4", maxlength: "1000" }, author?.bio ?? "")),
      field("Цитата", control("textarea", "quote", { rows: "2", maxlength: "300" }, author?.quote ?? "")),
      formError(),
      h(
        "div",
        { class: "button-row" },
        h("button", { type: "submit", class: "button" }, author ? "Сохранить" : "Добавить автора"),
        author && h("button", { type: "button", class: "button button-ghost", onclick: refresh }, "Не менять")
      )
    );

    handleSubmit(form, async (data) => {
      const body = Object.fromEntries(data);
      if (author) await api.patch(`/authors/${author.id}`, body);
      else await api.post("/authors", body);
      toast(author ? "Автор сохранён" : "Автор добавлен");
      refresh();
    });

    return form;
  };

  editor.append(authorForm(null));

  return adminShell(
    "authors",
    h(
      "ul",
      { class: "lines" },
      authors.map((author) =>
        h(
          "li",
          { class: "line line-text" },
          h("div", { class: "line-body" }, h("strong", {}, author.name), h("p", { class: "meta" }, h("span", {}, author.headline), h("span", {}, `Курсов: ${author._count.courses}`))),
          h(
            "div",
            { class: "line-actions" },
            actionButton(
              "Изменить",
              () => {
                editor.replaceChildren(authorForm(author));
                editor.scrollIntoView({ behavior: "smooth", block: "start" });
              },
              { class: "button-ghost button-small" }
            ),
            actionButton(
              "Удалить",
              async () => {
                if (!(await confirmDialog(`Удалить автора «${author.name}»?`, "Удалить"))) return;
                await api.delete(`/authors/${author.id}`);
                toast("Автор удалён");
                refresh();
              },
              { class: "button-ghost button-small is-danger" }
            )
          )
        )
      )
    ),
    editor
  );
}
