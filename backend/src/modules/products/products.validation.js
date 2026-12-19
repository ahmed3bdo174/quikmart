// Zod schemas for product, variant and image endpoints. Shared field schemas
// are reused across create/update; superRefine adds variant-mode rules.
const { z } = require("zod");
const { uuid: uuidString } = require("../../utils/uuid");
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(220)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug may contain lowercase letters, numbers and hyphens only"
  );
const money = z.number().min(0).max(9999999999);
const stock = z.number().int().min(0).max(1000000);
const sku = z.string().trim().min(1).max(100);
const attributes = z.record(z.string(), z.unknown());
const uuid = (label) => uuidString(`Invalid ${label}`);
const boolQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
// price is nullable on variants: NULL means "inherit the product price"
const variantFields = {
  sku,
  variantName: z.string().trim().min(1).max(150),
  price: money.nullable(),
  stockQuantity: stock,
  attributes,
  isActive: z.boolean(),
};
const variantInput = z.object({
  sku: variantFields.sku,
  variantName: variantFields.variantName,
  price: variantFields.price.optional(),
  stockQuantity: variantFields.stockQuantity.optional(),
  attributes: variantFields.attributes.optional(),
  isActive: variantFields.isActive.optional(),
});
const productFields = {
  // SKU is only required at the schema level when no variants are supplied
  categoryId: uuid("category id"),
  title: z.string().trim().min(1).max(200),
  slug,
  sku,
  description: z.string().trim().max(10000).nullable(),
  price: money,
  stockQuantity: stock,
  attributes,
  isActive: z.boolean(),
};
const nonEmpty = (data) => Object.keys(data).length > 0;
const listProductsValidation = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(60).default(24),
    q: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((val) => !/[<>"';&|$`\\]/.test(val), {
        message: "Search query contains invalid characters",
      })
      .optional(),
    category: slug.optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    inStock: boolQuery.optional(),
    includeInactive: boolQuery.optional(),
    sort: z
      .enum(["newest", "price_asc", "price_desc", "rating"])
      .default("newest"),
  }),
};
const productSlugValidation = {
  params: z.object({ slug }),
  query: z.object({ includeInactive: boolQuery.optional() }),
};
const createProductValidation = {
  body: z
    .object({
      categoryId: productFields.categoryId,
      title: productFields.title,
      slug: productFields.slug.optional(),
      sku: productFields.sku.optional(),
      description: productFields.description.optional(),
      price: productFields.price,
      stockQuantity: productFields.stockQuantity.optional(),
      attributes: productFields.attributes.optional(),
      isActive: productFields.isActive.optional(),
      variants: z.array(variantInput).max(100).optional(),
    })
    .superRefine((data, ctx) => {
      const hasVariants = (data.variants?.length ?? 0) > 0;
      // Variant-mode products get stock/SKU from variants, not the product row
      if (!hasVariants && !data.sku) {
        ctx.addIssue({
          code: "custom",
          path: ["sku"],
          message: "SKU is required for products without variants",
        });
      }
      if (hasVariants && data.stockQuantity > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["stockQuantity"],
          message: "Stock is managed per variant for this product",
        });
      }
    }),
};
const updateProductValidation = {
  params: z.object({ id: uuid("product id") }),
  body: z
    .object(productFields)
    .partial()
    .refine(nonEmpty, { message: "At least one field is required" }),
};
const productIdValidation = { params: z.object({ id: uuid("product id") }) };
const createVariantValidation = {
  params: z.object({ id: uuid("product id") }),
  body: variantInput,
};
const updateVariantValidation = {
  params: z.object({ id: uuid("product id"), variantId: uuid("variant id") }),
  body: z
    .object(variantFields)
    .partial()
    .refine(nonEmpty, { message: "At least one field is required" }),
};
const variantIdValidation = {
  params: z.object({ id: uuid("product id"), variantId: uuid("variant id") }),
};
const imageParamsValidation = {
  params: z.object({ id: uuid("product id"), imageId: uuid("image id") }),
};
const addImagesParamsValidation = {
  params: z.object({ id: uuid("product id") }),
};
// Parsed manually in the controller because multipart bodies send strings
const addImagesBodySchema = z.object({
  variantId: uuid("variant id").optional(),
});
module.exports = {
  listProductsValidation,
  productSlugValidation,
  createProductValidation,
  updateProductValidation,
  productIdValidation,
  createVariantValidation,
  updateVariantValidation,
  variantIdValidation,
  imageParamsValidation,
  addImagesParamsValidation,
  addImagesBodySchema,
};