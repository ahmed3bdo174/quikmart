// Zod schemas for order payloads. ORDER_STATUSES mirrors the DB status enum
// and the TRANSITIONS state machine in the service.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
  "refunded",
];
const orderParams = z.object({ id: uuid("Invalid order id") });
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const createOrderValidation = {
  body: z.object({
    addressId: uuid("Invalid address id").optional(),
    shippingAddress: z.object({
      recipientName: z.string().trim().min(1).max(120),
      phone: z.string().trim().regex(/^\+?[0-9\s-]{7,30}$/, "Invalid phone number"),
      line1: z.string().trim().min(1).max(200),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(1).max(100),
      governorate: z.string().trim().max(100).optional(),
      postalCode: z.string().trim().max(20).optional(),
    }).optional(),
    paymentMethod: z.enum(["cod", "online"]),
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,50}$/, "Invalid coupon code")
      .optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s-]{7,30}$/, "Invalid phone number")
      .optional(),
    notes: z.string().trim().max(1000).optional(),
  }).refine((data) => data.addressId || data.shippingAddress, {
    message: "Either addressId or shippingAddress is required",
  }),
};
const listOrdersValidation = {
  query: z.object({
    ...pagination,
    status: z.enum(ORDER_STATUSES).optional(),
    search: z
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
const orderIdValidation = { params: orderParams };
const adminListOrdersValidation = {
  query: z.object({
    ...pagination,
    status: z.enum(ORDER_STATUSES).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    userId: uuid().optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  }),
};
const updateOrderStatusValidation = {
  params: orderParams,
  body: z.object({ status: z.enum(ORDER_STATUSES) }),
};
module.exports = {
  createOrderValidation,
  listOrdersValidation,
  orderIdValidation,
  adminListOrdersValidation,
  updateOrderStatusValidation,
};