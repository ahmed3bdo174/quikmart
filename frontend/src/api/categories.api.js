// Category endpoints: public list/detail plus admin create/update/delete.
import { api, pick, noContent, cleanParams } from "./client";
export const categoriesApi = {
  list: (params, options) =>
    api
      .get("/categories", { params: cleanParams(params), ...options })
      .then(pick("categories")),
  getBySlug: (slug, params, options) =>
    api
      .get(`/categories/${encodeURIComponent(slug)}`, {
        params: cleanParams(params),
        ...options,
      })
      .then(pick("category")),
  create: (payload) => api.post("/categories", payload).then(pick("category")),
  update: (id, payload) =>
    api.patch(`/categories/${id}`, payload).then(pick("category")),
  remove: (id) => api.delete(`/categories/${id}`).then(noContent),
};