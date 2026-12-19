// Zod schemas for wishlist payloads.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const addToWishlistValidation = {
  body: z.object({
    productId: uuid("Invalid product id"),
    variantId: uuid("Invalid variant id").nullable().optional(),
  }),
};
const wishlistItemValidation = {
  params: z.object({ itemId: uuid("Invalid item id") }),
};
module.exports = { addToWishlistValidation, wishlistItemValidation };