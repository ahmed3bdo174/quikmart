// Zod schemas for review payloads. Rating is a 1-5 integer; comment optional.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const rating = z.number().int().min(1).max(5);
const comment = z.string().trim().max(2000);
const productParams = z.object({
  productId: uuid("Invalid product id"),
});
const reviewParams = z.object({ id: uuid("Invalid review id") });
const listReviewsValidation = {
  params: productParams,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
};
const createReviewValidation = {
  params: productParams,
  body: z.object({
    rating,
    comment: comment.nullable().optional(),
  }),
};
const updateReviewValidation = {
  params: reviewParams,
  body: z
    .object({
      rating: rating.optional(),
      comment: comment.nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
const reviewIdValidation = { params: reviewParams };
module.exports = {
  listReviewsValidation,
  createReviewValidation,
  updateReviewValidation,
  reviewIdValidation,
};