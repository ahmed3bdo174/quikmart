const { z } = require("zod");

const supportRequestValidation = {
  body: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(160),
    orderNumber: z.string().trim().max(40).optional(),
    subject: z
      .string()
      .trim()
      .min(3)
      .max(120)
      .regex(/^[^\r\n]+$/, "Subject must be a single line"),
    message: z.string().trim().min(10).max(5000),
  }),
};

module.exports = { supportRequestValidation };
