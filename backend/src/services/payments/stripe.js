// Stripe payment provider implementation
const Stripe = require("stripe");
const env = require("../../config/env");

const stripe = new Stripe(env.payment.apiKey, {
  apiVersion: "2024-12-18.acacia",
});

// Create a Stripe Checkout Session for online payment
const createAttempt = async ({ orderNumber, amount, orderId, userEmail }) => {
  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Order ${orderNumber}`,
              description: `Payment for order ${orderNumber}`,
            },
            unit_amount: Math.round(amount * 100), // Convert to cents
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${env.siteUrl}/orders/${orderId}?payment=success`,
      cancel_url: `${env.siteUrl}/orders/${orderId}?payment=cancelled`,
      customer_email: userEmail,
      metadata: {
        orderId,
        orderNumber,
      },
      payment_intent_data: {
        metadata: {
          orderId,
          orderNumber,
        },
      },
    });

    return {
      transactionRef: session.id,
      checkoutUrl: session.url,
      metadata: {
        sessionId: session.id,
        paymentIntentId: session.payment_intent,
      },
    };
  } catch (error) {
    console.error("Stripe session creation failed:", error);
    throw new Error(`Payment initialization failed: ${error.message}`);
  }
};

// Verify Stripe webhook signature
const verifyWebhook = (rawBody, signature) => {
  try {
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.payment.webhookSecret
    );
    return event;
  } catch (error) {
    console.error("Webhook signature verification failed:", error);
    throw new Error("Invalid webhook signature");
  }
};

module.exports = {
  createAttempt,
  verifyWebhook,
};
