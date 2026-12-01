import { paymentService } from "../services/paymentService.js";

export async function create(req, res) {
  // Срок и CVC проверены правилами и дальше не передаются: хранить их нельзя.
  const payment = await paymentService.create(req.data.id, req.user, {
    cardNumber: req.data.cardNumber
  });
  res.status(201).location(`/api/payments/${payment.id}`).json({ data: payment });
}

export async function resend(req, res) {
  res.json({ data: await paymentService.resendCode(req.data.id, req.user) });
}

export async function confirm(req, res) {
  res.json({ data: await paymentService.confirm(req.data.id, req.user, req.data.code) });
}

export async function getById(req, res) {
  res.json({ data: await paymentService.getById(req.data.id, req.user) });
}
