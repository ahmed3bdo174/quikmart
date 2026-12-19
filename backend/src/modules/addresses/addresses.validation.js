// Zod schemas for address payloads. Shared field schemas are reused between
// create (required) and update (optional) variants.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const title = z.string().trim().min(1, "Title is required").max(50);
const addressLine = z
  .string()
  .trim()
  .min(1, "Address line is required")
  .max(500);
const city = z.string().trim().min(1, "City is required").max(100);
const country = z.string().trim().min(1, "Country is required").max(100);
const postalCode = z.string().trim().min(1).max(20);
const idParams = z.object({ id: uuid("Invalid address id") });
// Create requires the full address; postalCode is the only optional field
const createAddressValidation = {
  body: z.object({
    title,
    addressLine,
    city,
    country,
    postalCode: postalCode.nullable().optional(),
    isDefault: z.boolean().optional().default(false),
  }),
};
const updateAddressValidation = {
  params: idParams,
  body: z
    .object({
      title: title.optional(),
      addressLine: addressLine.optional(),
      city: city.optional(),
      country: country.optional(),
      postalCode: postalCode.nullable().optional(),
      isDefault: z.boolean().optional(),
    })
    // Reject empty PATCH bodies so no-op updates don't hit the database
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
const addressIdValidation = { params: idParams };
module.exports = {
  createAddressValidation,
  updateAddressValidation,
  addressIdValidation,
};