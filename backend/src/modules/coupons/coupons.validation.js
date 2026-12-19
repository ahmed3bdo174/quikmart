// Zod schemas for coupon payloads. Codes are normalized to uppercase;
// superRefine adds cross-field rules (percentage <= 100, expiry after start).
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9_-]{3,50}$/,
    "Code must be 3-50 characters: letters, numbers, hyphen or underscore"
  );
const dateTime = z.string().datetime({ offset: true });
const fields = {
  code,
  discountType: z.enum(["fixed", "percentage"]),
  discountValue: z.number().positive("Discount value must be positive"),
  minOrderAmount: z.number().min(0),
  maxDiscount: z.number().positive().nullable(),
  usageLimit: z.number().int().positive().nullable(),
  perUserLimit: z.number().int().positive().nullable(),
  startsAt: dateTime.nullable(),
  expiresAt: dateTime.nullable(),
  isActive: z.boolean(),
};
// Cross-field rules shared by create and update schemas
const crossChecks = (data, ctx) => {
  if (
    data.discountType === "percentage" &&
    data.discountValue !== undefined &&
    data.discountValue > 100
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["discountValue"],
      message: "Percentage cannot exceed 100",
    });
  }
  if (
    data.startsAt &&
    data.expiresAt &&
    new Date(data.expiresAt) <= new Date(data.startsAt)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["expiresAt"],
      message: "Expiry date must be after the start date",
    });
  }
};
const idParams = z.object({ id: uuid("Invalid coupon id") });
const boolQuery = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const listCouponsValidation = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    isActive: boolQuery.optional(),
    search: z.string().trim().min(1).max(50).optional(),
  }),
};
const createCouponValidation = {
  body: z
    .object({
      code: fields.code,
      discountType: fields.discountType,
      discountValue: fields.discountValue,
      minOrderAmount: fields.minOrderAmount.optional(),
      maxDiscount: fields.maxDiscount.optional(),
      usageLimit: fields.usageLimit.optional(),
      perUserLimit: fields.perUserLimit.optional(),
      startsAt: fields.startsAt.optional(),
      expiresAt: fields.expiresAt.optional(),
      isActive: fields.isActive.optional(),
    })
    .superRefine(crossChecks),
};
const updateCouponValidation = {
  params: idParams,
  body: z
    .object(fields)
    .partial()
    .superRefine(crossChecks)
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
const couponIdValidation = { params: idParams };
const applyCouponValidation = { body: z.object({ code }) };
module.exports = {
  listCouponsValidation,
  createCouponValidation,
  updateCouponValidation,
  couponIdValidation,
  applyCouponValidation,
};