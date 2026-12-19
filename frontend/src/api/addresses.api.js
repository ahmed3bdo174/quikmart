// Customer address book endpoints (authenticated).
import { api, pick, noContent } from "./client";
export const addressesApi = {
  list: (options) => api.get("/addresses", options).then(pick("addresses")),
  get: (id, options) =>
    api.get(`/addresses/${id}`, options).then(pick("address")),
  create: (payload) => api.post("/addresses", payload).then(pick("address")),
  update: (id, payload) =>
    api.patch(`/addresses/${id}`, payload).then(pick("address")),
  setDefault: (id) =>
    api.patch(`/addresses/${id}/default`).then(pick("address")),
  remove: (id) => api.delete(`/addresses/${id}`).then(noContent),
};