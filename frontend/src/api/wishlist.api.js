// Customer wishlist endpoints (authenticated).
import { api, pick, noContent } from "./client";
export const wishlistApi = {
  list: (options) => api.get("/wishlist", options).then(pick("items")),
  add: ({ productId, variantId }) =>
    api.post("/wishlist", { productId, variantId }).then(pick("item")),
  remove: (itemId) => api.delete(`/wishlist/${itemId}`).then(noContent),
};