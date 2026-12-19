// Admin user-management endpoints (list, detail with stats, role/status update).
import { api, pick, unwrap, cleanParams } from "./client";
export const usersApi = {
  list: (params, options) =>
    api.get("/users", { params: cleanParams(params), ...options }).then(unwrap),
  get: (id, options) => api.get(`/users/${id}`, options).then(pick("user")),
  update: (id, payload) => api.patch(`/users/${id}`, payload).then(pick("user")),
};