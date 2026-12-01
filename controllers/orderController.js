import { orderService } from "../services/orderService.js";

export async function create(req, res) {
  // Владелец заявки — всегда пользователь из токена; userId из тела запроса не читается.
  const order = await orderService.create(req.user.id, req.data.courseIds);
  res.status(201).location(`/api/orders/${order.id}`).json({ data: order });
}

export async function listOwn(req, res) {
  res.json({ data: await orderService.listOwn(req.user.id) });
}

export async function listAll(req, res) {
  res.json({ data: await orderService.listAll(req.data) });
}

export async function getById(req, res) {
  res.json({ data: await orderService.getById(req.data.id, req.user) });
}

export async function cancel(req, res) {
  res.json({ data: await orderService.cancelOwn(req.data.id, req.user) });
}

export async function setStatus(req, res) {
  res.json({ data: await orderService.setStatus(req.data.id, req.data.status) });
}
