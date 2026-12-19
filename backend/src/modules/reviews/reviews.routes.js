// Review routes. Listing is public; creating requires auth + verified
// purchase (enforced in the service); edits/deletes are owner-or-moderator.
const express = require("express");
const controller = require("./reviews.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { strictLimiter } = require("../../middlewares/ratelimiter.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  listReviewsValidation,
  createReviewValidation,
  updateReviewValidation,
  reviewIdValidation,
} = require("./reviews.validation");
const router = express.Router();
router.get(
  "/products/:productId/reviews",
  validate(listReviewsValidation),
  controller.list
);
router.post(
  "/products/:productId/reviews",
  authenticate,
  strictLimiter,
  validate(createReviewValidation),
  controller.create
);
router.patch(
  "/reviews/:id",
  authenticate,
  validate(updateReviewValidation),
  controller.update
);
router.delete(
  "/reviews/:id",
  authenticate,
  validate(reviewIdValidation),
  controller.remove
);
module.exports = router;