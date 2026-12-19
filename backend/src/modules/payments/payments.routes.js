// Payment routes. /webhook is unauthenticated but IP-allowlisted and
// HMAC-signature verified; customer endpoints require auth; initiation is
// rate-limited and idempotent.
const express = require("express");
const controller = require("./payments.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const {
  paymentWebhookIpGuard,
} = require("../../middlewares/ipWhiteList.middleware");
const { strictLimiter } = require("../../middlewares/ratelimiter.middleware");
const { idempotent } = require("../../middlewares/idempotency.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  orderIdValidation,
  webhookValidation,
} = require("./payments.validation");
const router = express.Router();
router.post(
  "/webhook",
  paymentWebhookIpGuard,
  controller.verifyWebhookSignature,
  validate(webhookValidation),
  controller.webhook
);
router.post(
  "/orders/:orderId/initiate",
  authenticate,
  strictLimiter,
  validate(orderIdValidation),
  idempotent(),
  controller.initiate
);
router.get(
  "/orders/:orderId",
  authenticate,
  validate(orderIdValidation),
  controller.listForOrder
);
module.exports = router;