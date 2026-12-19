// HTTP layer for payments. verifyWebhookSignature runs before the webhook
// handler and checks the signature (Stripe uses Stripe-Signature header).
const env = require("../../config/env");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const { isValidSignature, getProvider } = require("../../services/payments");
const paymentsService = require("./payments.service");
const verifyWebhookSignature = (req, res, next) => {
  // rawBody was captured by express.json's verify callback in app.js
  if (!req.rawBody) {
    return next(ApiError.internal("Raw request body is not available"));
  }
  
  // For Stripe webhooks, use Stripe's signature verification
  if (env.payment.provider === "stripe") {
    const stripeProvider = getProvider();
    try {
      // Verify Stripe webhook signature
      const event = stripeProvider.verifyWebhook(
        req.rawBody,
        req.headers["stripe-signature"]
      );
      // Replace req.body with the verified event
      req.body = event;
      return next();
    } catch (error) {
      return next(ApiError.unauthorized(`Invalid webhook signature: ${error.message}`));
    }
  }
  
  // For other providers (mock), use HMAC signature verification
  if (!env.payment.webhookSecret) {
    return next(ApiError.serviceUnavailable("Webhook is not configured"));
  }
  if (!isValidSignature(req.rawBody, req.headers["x-signature"])) {
    return next(ApiError.unauthorized("Invalid webhook signature"));
  }
  next();
};
const listForOrder = asyncHandler(async (req, res) => {
  const payments = await paymentsService.listForOrder(
    req.user.id,
    req.params.orderId
  );
  res.json({ status: "success", data: { payments } });
});
const initiate = asyncHandler(async (req, res) => {
  const payment = await paymentsService.initiate(
    req.user.id,
    req.params.orderId
  );
  res.status(201).json({ status: "success", data: { payment } });
});
const webhook = asyncHandler(async (req, res) => {
  await paymentsService.handleWebhook(req.body);
  res.json({ status: "success", data: { received: true } });
});
module.exports = { verifyWebhookSignature, listForOrder, initiate, webhook };