import { api, assetUrl } from "../api.js";
import { h } from "../dom.js";
import { actionButton, confirmDialog, emptyState, formatDate, formatMoney, formatPrice, statusBadge, toast } from "../ui.js";

export function orderCard(order, actions, owner) {
  const payment = order.payments?.[0];

  return h(
    "li",
    { class: "order" },
    h(
      "div",
      { class: "order-head" },
      h("h2", {}, `Заявка № ${order.id}`),
      statusBadge(order.status),
      h("p", { class: "meta" }, owner && h("span", {}, owner), h("span", {}, formatDate(order.createdAt)), payment && h("span", {}, `${payment.cardBrand} •••• ${payment.cardLast4}${payment.status === "refunded" ? ", возврат" : ""}`))
    ),
    h(
      "ul",
      { class: "lines" },
      order.enrollments.map((item) =>
        h(
          "li",
          { class: "line" },
          h("img", { src: assetUrl(item.course.coverUrl), alt: "", width: 96, height: 60 }),
          h("div", { class: "line-body" }, h("a", { href: `#/courses/${item.course.id}` }, item.course.title)),
          h("span", { class: "price" }, formatPrice(item.price))
        )
      )
    ),
    h(
      "div",
      { class: "order-foot" },
      h("p", {}, "Итого: ", h("strong", { class: "price" }, formatMoney(order.total))),
      h("div", { class: "button-row" }, actions)
    )
  );
}

export async function ordersPage({ refresh }) {
  const { data: orders } = await api.get("/orders/my");

  const actions = (order) => [
    order.status === "new" && h("a", { class: "button button-small button-marker", href: `#/pay/${order.id}` }, "Оплатить"),
    order.payments?.length > 0 && h("a", { class: "button button-small button-ghost", href: `#/receipt/${order.payments[0].id}` }, "Чек"),
    order.status === "new" &&
      actionButton(
        "Отменить заявку",
        async () => {
          if (!(await confirmDialog(`Отменить заявку № ${order.id}?`, "Отменить заявку"))) return;
          await api.patch(`/orders/${order.id}/cancel`);
          toast("Заявка отменена");
          refresh();
        },
        { class: "button-ghost button-small is-danger" }
      )
  ];

  return h(
    "div",
    { class: "wrap narrow" },
    h("h1", {}, "Мои заявки"),
    orders.length === 0
      ? emptyState("Заявок пока нет", "Добавьте курсы в корзину и оформите первую заявку.", { href: "#/catalog", label: "Выбрать курс" }, "cart")
      : h("ul", { class: "orders" }, orders.map((order) => orderCard(order, actions(order))))
  );
}
