// Zod schemas for cart payloads. MAX_LINE_QUANTITY is exported because the
// service layer enforces it again on merged quantities.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const MAX_LINE_QUANTITY = 99;
const quantity = z
  .number({ invalid_type_error: "Quantity must be a number" })
  .int("Quantity must be a whole number")
  .min(1, "Quantity must be at least 1")
  .max(MAX_LINE_QUANTITY, `Quantity cannot exceed ${MAX_LINE_QUANTITY}`);
const itemIdParams = z.object({ itemId: uuid("Invalid item id") });
const addItemValidation = {
  body: z.object({
    productId: uuid("Invalid product id"),
    variantId: uuid("Invalid variant id").nullable().optional(),
    quantity: quantity.optional(),
  }),
};
const updateItemValidation = {
  params: itemIdParams,
  body: z.object({ quantity }),
};
const removeItemValidation = { params: itemIdParams };
module.exports = {
  MAX_LINE_QUANTITY,
  addItemValidation,
  updateItemValidation,
  removeItemValidation,
};