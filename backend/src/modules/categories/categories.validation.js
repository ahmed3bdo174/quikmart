// Zod schemas for category payloads. Query booleans arrive as strings and are
// transformed into real booleans.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const name = z.string().trim().min(1, "Name is required").max(120);
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(140)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug may contain lowercase letters, numbers and hyphens only"
  );
const description = z.string().trim().max(2000);
const parentId = uuid("Invalid parent id");
const boolQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const idParams = z.object({ id: uuid("Invalid category id") });
const listCategoriesValidation = {
  query: z.object({
    tree: boolQuery.optional(),
    includeInactive: boolQuery.optional(),
    q: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((val) => !/[<>"';&|$`\\]/.test(val), {
        message: "Search query contains invalid characters",
      })
      .optional(),
  }),
};
const categorySlugValidation = {
  params: z.object({ slug }),
  query: z.object({ includeInactive: boolQuery.optional() }),
};
const createCategoryValidation = {
  body: z.object({
    name,
    slug: slug.optional(),
    description: description.nullable().optional(),
    parentId: parentId.nullable().optional(),
    isActive: z.boolean().optional(),
  }),
};
const updateCategoryValidation = {
  params: idParams,
  body: z
    .object({
      name: name.optional(),
      slug: slug.optional(),
      description: description.nullable().optional(),
      parentId: parentId.nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
const categoryIdValidation = { params: idParams };
module.exports = {
  listCategoriesValidation,
  categorySlugValidation,
  createCategoryValidation,
  updateCategoryValidation,
  categoryIdValidation,
};