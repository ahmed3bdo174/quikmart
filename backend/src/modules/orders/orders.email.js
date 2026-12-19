// Order email notifications: confirmation, status updates, payment confirmation
const mailer = require("../../config/mailer");
const env = require("../../config/env");

const formatPrice = (amount) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
};

const escapeHtml = (value) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

// Send order confirmation email
const sendOrderConfirmation = async ({ order, items, user }) => {
  if (!mailer.isConfigured) {
    console.warn("SMTP not configured, skipping order confirmation email");
    return;
  }

  const itemsHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${escapeHtml(item.title)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">${formatPrice(item.lineTotal)}</td>
      </tr>
    `
    )
    .join("");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Order Confirmation</h1>
      <p>Hi ${escapeHtml(user.fullName)},</p>
      <p>Thank you for your order! Your order <strong>${escapeHtml(order.orderNumber)}</strong> has been placed successfully.</p>
      
      <h2 style="color: #333; margin-top: 30px;">Order Summary</h2>
      <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
        <thead>
          <tr style="background: #f5f5f5;">
            <th style="padding: 8px; text-align: left;">Item</th>
            <th style="padding: 8px; text-align: center;">Qty</th>
            <th style="padding: 8px; text-align: right;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>
      
      <div style="margin-top: 20px; padding: 15px; background: #f9f9f9; border-radius: 5px;">
        <p><strong>Subtotal:</strong> ${formatPrice(order.subtotal)}</p>
        ${order.discountTotal > 0 ? `<p><strong>Discount:</strong> -${formatPrice(order.discountTotal)}</p>` : ""}
        <p><strong>Shipping:</strong> ${formatPrice(order.shippingFee)}</p>
        <p style="font-size: 18px; font-weight: bold; margin-top: 10px;">
          <strong>Total:</strong> ${formatPrice(order.totalAmount)}
        </p>
      </div>
      
      <p style="margin-top: 20px; color: #666;">
        Payment Method: ${order.paymentMethod === "cod" ? "Cash on Delivery" : "Online Payment"}
      </p>
      
      <p style="margin-top: 30px;">
        <a href="${env.siteUrl}/orders/${order.id}" style="background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
          View Order Details
        </a>
      </p>
      
      <p style="margin-top: 30px; color: #999; font-size: 12px;">
        If you have any questions, please contact our support team.
      </p>
    </div>
  `;

  const text = `
Order Confirmation

Hi ${user.fullName},

Thank you for your order! Your order ${order.orderNumber} has been placed successfully.

Order Summary:
${items.map((item) => `- ${item.title} x${item.quantity}: ${formatPrice(item.lineTotal)}`).join("\n")}

Subtotal: ${formatPrice(order.subtotal)}
Discount: ${formatPrice(order.discountTotal)}
Shipping: ${formatPrice(order.shippingFee)}
Total: ${formatPrice(order.totalAmount)}

Payment Method: ${order.paymentMethod === "cod" ? "Cash on Delivery" : "Online Payment"}

View your order: ${env.siteUrl}/orders/${order.id}

If you have any questions, please contact our support team.
  `;

  try {
    await mailer.sendEmail({
      to: user.email,
      subject: `Order Confirmation - ${order.orderNumber}`,
      text,
      html,
    });
    console.log(`Order confirmation email sent to ${user.email}`);
  } catch (error) {
    console.error("Failed to send order confirmation email:", error);
  }
};

// Send order status update email
const sendOrderStatusUpdate = async ({ order, user, oldStatus, newStatus }) => {
  if (!mailer.isConfigured) {
    console.warn("SMTP not configured, skipping order status update email");
    return;
  }

  const statusMessages = {
    confirmed: "Your order has been confirmed and is being prepared for shipment.",
    processing: "Your order is now being processed.",
    shipped: "Your order has been shipped! Track your package using the tracking number provided.",
    delivered: "Your order has been delivered. We hope you enjoy your purchase!",
    cancelled: "Your order has been cancelled. If you have any questions, please contact support.",
    returned: "Your order has been marked as returned.",
    refunded: "Your order has been refunded. The amount will be credited to your original payment method.",
  };

  const message = statusMessages[newStatus] || `Your order status has been updated to ${newStatus}.`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Order Status Update</h1>
      <p>Hi ${escapeHtml(user.fullName)},</p>
      <p>Your order <strong>${escapeHtml(order.orderNumber)}</strong> status has been updated.</p>
      
      <div style="margin: 20px 0; padding: 15px; background: #f0f8ff; border-left: 4px solid #007bff; border-radius: 5px;">
        <p style="margin: 0;"><strong>Previous Status:</strong> ${oldStatus}</p>
        <p style="margin: 10px 0 0 0;"><strong>New Status:</strong> ${newStatus}</p>
      </div>
      
      <p>${message}</p>
      
      <p style="margin-top: 30px;">
        <a href="${env.siteUrl}/orders/${order.id}" style="background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
          View Order Details
        </a>
      </p>
      
      <p style="margin-top: 30px; color: #999; font-size: 12px;">
        If you have any questions, please contact our support team.
      </p>
    </div>
  `;

  const text = `
Order Status Update

Hi ${user.fullName},

Your order ${order.orderNumber} status has been updated.

Previous Status: ${oldStatus}
New Status: ${newStatus}

${message}

View your order: ${env.siteUrl}/orders/${order.id}

If you have any questions, please contact our support team.
  `;

  try {
    await mailer.sendEmail({
      to: user.email,
      subject: `Order Status Update - ${order.orderNumber}`,
      text,
      html,
    });
    console.log(`Order status update email sent to ${user.email}`);
  } catch (error) {
    console.error("Failed to send order status update email:", error);
  }
};

// Send payment confirmation email
const sendPaymentConfirmation = async ({ order, user, payment }) => {
  if (!mailer.isConfigured) {
    console.warn("SMTP not configured, skipping payment confirmation email");
    return;
  }

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Payment Confirmation</h1>
      <p>Hi ${escapeHtml(user.fullName)},</p>
      <p>Your payment for order <strong>${escapeHtml(order.orderNumber)}</strong> has been confirmed.</p>
      
      <div style="margin: 20px 0; padding: 15px; background: #f0fff0; border-left: 4px solid #28a745; border-radius: 5px;">
        <p style="margin: 0;"><strong>Amount Paid:</strong> ${formatPrice(payment.amount)}</p>
        <p style="margin: 10px 0 0 0;"><strong>Payment Method:</strong> ${payment.method === "cod" ? "Cash on Delivery" : "Online Payment"}</p>
        ${payment.transactionRef ? `<p style="margin: 10px 0 0 0;"><strong>Transaction ID:</strong> ${escapeHtml(payment.transactionRef)}</p>` : ""}
      </div>
      
      <p>Your order will be processed and shipped soon. We'll keep you updated on the status.</p>
      
      <p style="margin-top: 30px;">
        <a href="${env.siteUrl}/orders/${order.id}" style="background: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
          View Order Details
        </a>
      </p>
      
      <p style="margin-top: 30px; color: #999; font-size: 12px;">
        If you have any questions, please contact our support team.
      </p>
    </div>
  `;

  const text = `
Payment Confirmation

Hi ${user.fullName},

Your payment for order ${order.orderNumber} has been confirmed.

Amount Paid: ${formatPrice(payment.amount)}
Payment Method: ${payment.method === "cod" ? "Cash on Delivery" : "Online Payment"}
${payment.transactionRef ? `Transaction ID: ${payment.transactionRef}` : ""}

Your order will be processed and shipped soon. We'll keep you updated on the status.

View your order: ${env.siteUrl}/orders/${order.id}

If you have any questions, please contact our support team.
  `;

  try {
    await mailer.sendEmail({
      to: user.email,
      subject: `Payment Confirmation - ${order.orderNumber}`,
      text,
      html,
    });
    console.log(`Payment confirmation email sent to ${user.email}`);
  } catch (error) {
    console.error("Failed to send payment confirmation email:", error);
  }
};

module.exports = {
  sendOrderConfirmation,
  sendOrderStatusUpdate,
  sendPaymentConfirmation,
};
