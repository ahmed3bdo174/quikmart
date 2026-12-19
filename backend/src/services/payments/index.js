// Payment provider abstraction. Supports Stripe for real payments.
// The "mock" provider is kept for development/testing.
const crypto = require("crypto");
const env = require("../../config/env");
const ApiError = require("../../utils/ApiError");
const stripeProvider = require("./stripe");

const providers = {
  mock: {
    createAttempt: async ({ orderNumber, amount }) => ({
      transactionRef: `mock_${crypto.randomUUID()}`,
      checkoutUrl: null,
      metadata: { orderNumber, amount },
    }),
  },
  stripe: stripeProvider,
};

// Returns the configured provider, throwing 503 if PAYMENT_PROVIDER names an
// unsupported one
const getProvider = () => {
  const provider = providers[env.payment.provider];
  if (!provider) {
    throw ApiError.serviceUnavailable(
      `Payment provider "${env.payment.provider}" is not supported`
    );
  }
  return { name: env.payment.provider, ...provider };
};

// HMAC-SHA256 signature used to verify inbound payment webhooks
const signPayload = (rawBody) =>
  crypto
    .createHmac("sha256", env.payment.webhookSecret)
    .update(rawBody)
    .digest("hex");

// Constant-time signature check; rejects when no secret is configured
const isValidSignature = (rawBody, signature) => {
  if (!env.payment.webhookSecret || typeof signature !== "string") return false;
  const expected = Buffer.from(signPayload(rawBody), "hex");
  let received;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
};

module.exports = { getProvider, signPayload, isValidSignature };
