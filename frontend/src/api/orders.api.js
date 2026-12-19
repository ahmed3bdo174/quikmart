// Order endpoints: customer create/list/detail/cancel plus admin list/detail/
// status-update. Order creation requires an Idempotency-Key header so retries
// can't create duplicate orders.
import { api, pick, unwrap, cleanParams } from "./client";
// Builds the axios config carrying the Idempotency-Key header; throws early
// if no key was generated (guards against accidental duplicate submissions)
const withIdempotency = (key) => {
  if (!key) throw new Error("An idempotency key is required for this request");
  return { headers: { "Idempotency-Key": key } };
};
export const ordersApi = {
  // Customer endpoints
  create: (payload, idempotencyKey) =>
    api.post("/orders", payload, withIdempotency(idempotencyKey)).then(pick("order")),
  list: (params, options) =>
    api.get("/orders", { params: cleanParams(params), ...options }).then(unwrap),
  get: (id, options) => api.get(`/orders/${id}`, options).then(pick("order")),
  cancel: (id) => api.post(`/orders/${id}/cancel`).then(pick("order")),
  // Admin endpoints (/orders/admin/* — must stay ordered before /orders/:id
  // on the backend, which they are)
  adminList: (params, options) =>
    api
      .get("/orders/admin", { params: cleanParams(params), ...options })
      .then(unwrap),
  adminGet: (id, options) =>
    api.get(`/orders/admin/${id}`, options).then(pick("order")),
  adminUpdateStatus: (id, status) =>
    api.patch(`/orders/admin/${id}/status`, { status }).then(pick("order")),
};