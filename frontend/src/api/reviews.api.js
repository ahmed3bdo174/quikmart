// Product review endpoints: public listing, authenticated create (verified
// purchase required server-side), owner edit, owner/admin delete.
import { api, pick, unwrap, noContent, cleanParams } from "./client";
export const reviewsApi = {
  listForProduct: (productId, params, options) =>
    api
      .get(`/products/${productId}/reviews`, {
        params: cleanParams(params),
        ...options,
      })
      .then(unwrap),
  create: (productId, payload) =>
    api.post(`/products/${productId}/reviews`, payload).then(pick("review")),
  update: (id, payload) =>
    api.patch(`/reviews/${id}`, payload).then(pick("review")),
  remove: (id) => api.delete(`/reviews/${id}`).then(noContent),
};