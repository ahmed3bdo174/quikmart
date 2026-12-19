// Shipment endpoints: customer tracking lookup for their order plus admin
// list/create/details/status management.
import { api, pick, unwrap, cleanParams } from "./client";
export const shipmentsApi = {
  getForOrder: (orderId, options) =>
    api.get(`/shipments/orders/${orderId}`, options).then(pick("shipment")),
  list: (params, options) =>
    api
      .get("/shipments", { params: cleanParams(params), ...options })
      .then(unwrap),
  get: (id, options) =>
    api.get(`/shipments/${id}`, options).then(pick("shipment")),
  create: (payload) => api.post("/shipments", payload).then(pick("shipment")),
  updateDetails: (id, payload) =>
    api.patch(`/shipments/${id}`, payload).then(pick("shipment")),
  updateStatus: (id, status) =>
    api.patch(`/shipments/${id}/status`, { status }).then(pick("shipment")),
};