// Shopping cart endpoints (authenticated). Every mutation returns the full
// updated cart so callers can replace cache state directly.
import { api, pick } from "./client";
export const cartApi = {
  get: (options) => api.get("/cart", options).then(pick("cart")),
  addItem: ({ productId, variantId, quantity }) =>
    api.post("/cart/items", { productId, variantId, quantity }).then(pick("cart")),
  updateItem: (itemId, quantity) =>
    api.patch(`/cart/items/${itemId}`, { quantity }).then(pick("cart")),
  removeItem: (itemId) => api.delete(`/cart/items/${itemId}`).then(pick("cart")),
  clear: () => api.delete("/cart").then(pick("cart")),
};