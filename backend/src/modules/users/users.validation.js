// Zod schemas for admin user-management endpoints.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
// Query strings arrive as "true"/"false"; transform to a real boolean
const boolQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const idParams = z.object({ id: uuid("Invalid user id") });
const listUsersValidation = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().min(1).max(100).optional(),
    role: z.enum(["customer", "admin"]).optional(),
    isActive: boolQuery.optional(),
  }),
};
const userIdValidation = { params: idParams };
const updateUserValidation = {
  params: idParams,
  body: z
    .object({
      isActive: z.boolean().optional(),
      role: z.enum(["customer", "admin"]).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
module.exports = { listUsersValidation, userIdValidation, updateUserValidation };