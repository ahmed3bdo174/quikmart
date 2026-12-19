// Coupon endpoints: public validate (checkout preview) plus admin CRUD.
import { api, pick, unwrap, noContent, cleanParams } from "./client";
export const couponsApi = {
  listPublicOffers: (options) =>
    api.get("/coupons/offers", options).then(unwrap),
  validate: (code) => api.post("/coupons/validate", { code }).then(unwrap),
  list: (params, options) =>
    api.get("/coupons", { params: cleanParams(params), ...options }).then(unwrap),
  get: (id, options) => api.get(`/coupons/${id}`, options).then(pick("coupon")),
  create: (payload) => api.post("/coupons", payload).then(pick("coupon")),
  update: (id, payload) =>
    api.patch(`/coupons/${id}`, payload).then(pick("coupon")),
  remove: (id) => api.delete(`/coupons/${id}`).then(noContent),
};