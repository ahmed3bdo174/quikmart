// Zod schemas for payment endpoints. Webhook payloads require an amount when
// status is "paid" so it can be verified against the stored payment.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const orderParams = z.object({ orderId: uuid("Invalid order id") });
const orderIdValidation = { params: orderParams };
const webhookValidation = {
  body: z.object({
    // Stripe webhook format
    type: z.string().optional(),
    data: z.object({
      object: z.object({
        id: z.string().optional(),
        payment_status: z.string().optional(),
        amount_total: z.number().optional(),
        metadata: z.object({
          orderId: z.string().optional(),
          orderNumber: z.string().optional(),
        }).optional(),
      }).optional(),
    }).optional(),
    // Legacy mock webhook format
    transactionRef: z.string().trim().min(1).max(150).optional(),
    status: z.enum(["paid", "failed"]).optional(),
    amount: z.number().min(0).optional(),
  }).refine((data) => {
    // Must have either Stripe format (type + data.object) or legacy format (transactionRef + status)
    const isStripe = data.type && data.data?.object;
    const isLegacy = data.transactionRef && data.status;
    return isStripe || isLegacy;
  }, {
    message: "Webhook must be either Stripe format or legacy format",
  }),
};
module.exports = { orderIdValidation, webhookValidation };