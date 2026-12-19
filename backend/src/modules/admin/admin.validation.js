// Zod schemas for admin permission endpoints. Permission codes follow a
// dotted lowercase convention like "products.manage".
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const userIdParams = z.object({ userId: uuid("Invalid user id") });
const permissionCode = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z_]+(\.[a-z_]+)+$/, "Invalid permission code");
const adminPermissionsValidation = { params: userIdParams };
const grantPermissionValidation = {
  params: userIdParams,
  body: z.object({
    permissionCode,
    canGrant: z.boolean().optional(),
  }),
};
const revokePermissionValidation = {
  params: z.object({
    userId: uuid("Invalid user id"),
    code: permissionCode,
  }),
};
module.exports = {
  adminPermissionsValidation,
  grantPermissionValidation,
  revokePermissionValidation,
};