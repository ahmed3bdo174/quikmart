// Payment endpoints. initiate() starts an online payment for an order and,
// like order creation, requires an Idempotency-Key to prevent double charges.
import { api, pick } from "./client";
export const paymentsApi = {
  initiate: (orderId, idempotencyKey) => {
    if (!idempotencyKey) {
      throw new Error("An idempotency key is required for this request");
    }
    return api
      .post(`/payments/orders/${orderId}/initiate`, null, {
        headers: { "Idempotency-Key": idempotencyKey },
      })
      .then(pick("payment"));
  },
  listForOrder: (orderId, options) =>
    api.get(`/payments/orders/${orderId}`, options).then(pick("payments")),
};