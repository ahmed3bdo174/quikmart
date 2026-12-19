// Payment business logic: listing an order's payments, initiating an online
// checkout attempt via the configured provider, and processing provider
// webhooks that mark payments paid/failed.
const env = require("../../config/env");
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const { getProvider } = require("../../services/payments");
const orderEmail = require("../orders/orders.email");
const toCents = (value) => Math.round(Number(value) * 100);
const PAYMENT_COLUMNS = `id, order_id, payment_method, payment_status, provider,
  transaction_ref, amount, paid_at, created_at`;
const toPayment = (row, extra = {}) => ({
  id: row.id,
  orderId: row.order_id,
  method: row.payment_method,
  status: row.payment_status,
  provider: row.provider,
  transactionRef: row.transaction_ref,
  amount: Number(row.amount),
  paidAt: row.paid_at,
  createdAt: row.created_at,
  ...extra,
});
// Loads an order only if it belongs to the user; optional FOR UPDATE lock
const loadOwnOrder = async (db, userId, orderId, lock = false) => {
  const { rows } = await db.query(
    `SELECT id, order_number, status, total_amount
     FROM orders
     WHERE id = $1 AND user_id = $2 ${lock ? "FOR UPDATE" : ""}`,
    [orderId, userId]
  );
  if (!rows[0]) throw ApiError.notFound("Order not found");
  return rows[0];
};
const listForOrder = async (userId, orderId) => {
  await loadOwnOrder(pool, userId, orderId);
  const { rows } = await pool.query(
    `SELECT ${PAYMENT_COLUMNS}
     FROM payments
     WHERE order_id = $1
     ORDER BY created_at DESC`,
    [orderId]
  );
  return rows.map((row) => toPayment(row));
};
// Starts (or restarts) an online payment: creates a provider attempt, fails
// stale pending attempts, and reuses the placeholder payment row created at
// checkout when possible.
const initiate = async (userId, orderId) => {
  const provider = getProvider();
  return withTransaction(async (client) => {
    const order = await loadOwnOrder(client, userId, orderId, true);
    const { rows: payments } = await client.query(
      `SELECT ${PAYMENT_COLUMNS}
       FROM payments
       WHERE order_id = $1
       ORDER BY created_at DESC
       FOR UPDATE`,
      [orderId]
    );
    if (!payments.some((payment) => payment.payment_method === "online")) {
      throw ApiError.badRequest("This order is not an online payment order");
    }
    if (payments.some((payment) => payment.payment_status === "paid")) {
      throw ApiError.conflict("This order is already paid");
    }
    if (order.status !== "pending") {
      throw ApiError.conflict("This order can no longer be paid");
    }
    // Get user email for Stripe checkout
    const { rows: users } = await client.query(
      `SELECT email FROM users WHERE id = $1`,
      [userId]
    );
    const userEmail = users[0]?.email;
    
    const attempt = await provider.createAttempt({
      orderNumber: order.order_number,
      amount: Number(order.total_amount),
      orderId,
      userEmail,
    });
    const placeholder = payments.find(
      (payment) =>
        payment.payment_method === "online" &&
        payment.payment_status === "pending" &&
        payment.transaction_ref === null
    );
    // Any earlier pending attempt with a transaction ref is superseded
    await client.query(
      `UPDATE payments
       SET payment_status = 'failed', updated_at = CURRENT_TIMESTAMP
       WHERE order_id = $1
         AND payment_method = 'online'
         AND payment_status = 'pending'
         AND transaction_ref IS NOT NULL`,
      [orderId]
    );
    let row;
    if (placeholder) {
      const { rows } = await client.query(
        `UPDATE payments
         SET provider = $1, transaction_ref = $2, metadata = $3::jsonb,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING ${PAYMENT_COLUMNS}`,
        [
          provider.name,
          attempt.transactionRef,
          JSON.stringify(attempt.metadata ?? {}),
          placeholder.id,
        ]
      );
      row = rows[0];
    } else {
      const { rows } = await client.query(
        `INSERT INTO payments
           (order_id, payment_method, payment_status, provider,
            transaction_ref, amount, metadata)
         VALUES ($1, 'online', 'pending', $2, $3, $4, $5::jsonb)
         RETURNING ${PAYMENT_COLUMNS}`,
        [
          orderId,
          provider.name,
          attempt.transactionRef,
          order.total_amount,
          JSON.stringify(attempt.metadata ?? {}),
        ]
      );
      row = rows[0];
    }
    return toPayment(row, { checkoutUrl: attempt.checkoutUrl });
  });
};
// Provider webhook handler: idempotent (already-paid payments are ignored),
// verifies the amount matches, and confirms the order on success.
// Supports both Stripe webhooks and legacy mock webhooks.
const handleWebhook = async (payload) => {
  // Handle Stripe webhook format
  if (payload.type && payload.data?.object) {
    const event = payload;
    const session = event.data.object;
    
    // Only process checkout.session.completed events
    if (event.type !== "checkout.session.completed") {
      return { duplicate: true, ignored: true };
    }
    
    // Extract payment details from Stripe session
    const transactionRef = session.id;
    const status = session.payment_status === "paid" ? "paid" : "failed";
    const amount = session.amount_total ? session.amount_total / 100 : 0; // Convert cents to dollars
    
    return withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT id, order_id, payment_status, amount
         FROM payments
         WHERE provider = $1 AND transaction_ref = $2
         FOR UPDATE`,
        ["stripe", transactionRef]
      );
      const payment = rows[0];
      if (!payment) throw ApiError.notFound("Payment not found");
      // Terminal states are not overwritten by late/duplicate webhooks
      if (["paid", "refunded"].includes(payment.payment_status)) {
        return { duplicate: true };
      }
      if (status === "paid") {
        // Amount must match exactly (in cents) to prevent tampered notifications
        if (toCents(amount) !== toCents(payment.amount)) {
          throw ApiError.badRequest("Amount does not match the payment");
        }
        await client.query(
          `UPDATE payments
           SET payment_status = 'paid', paid_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [payment.id]
        );
        await client.query(
          `UPDATE orders
           SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 AND status = 'pending'`,
          [payment.order_id]
        );
      } else {
        await client.query(
          `UPDATE payments
           SET payment_status = 'failed', updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 AND payment_status = 'pending'`,
          [payment.id]
        );
      }
      return { duplicate: false };
    });
  }
  
  // Handle legacy mock webhook format
  const { transactionRef, status, amount } = payload;
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, order_id, payment_status, amount
       FROM payments
       WHERE provider = $1 AND transaction_ref = $2
       FOR UPDATE`,
      [env.payment.provider, transactionRef]
    );
    const payment = rows[0];
    if (!payment) throw ApiError.notFound("Payment not found");
    // Terminal states are not overwritten by late/duplicate webhooks
    if (["paid", "refunded"].includes(payment.payment_status)) {
      return { duplicate: true };
    }
    if (status === "paid") {
      // Amount must match exactly (in cents) to prevent tampered notifications
      if (toCents(amount) !== toCents(payment.amount)) {
        throw ApiError.badRequest("Amount does not match the payment");
      }
      await client.query(
        `UPDATE payments
         SET payment_status = 'paid', paid_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [payment.id]
      );
      await client.query(
        `UPDATE orders
         SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND status = 'pending'`,
        [payment.order_id]
      );
      
      // Send payment confirmation email (async, don't block response)
      const { rows: orderRows } = await client.query(
        `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email
         FROM orders o
         JOIN users u ON u.id = o.user_id
         WHERE o.id = $1`,
        [payment.order_id]
      );
      if (orderRows[0]) {
        const order = orderRows[0];
        orderEmail.sendPaymentConfirmation({
          order: {
            id: order.id,
            orderNumber: order.order_number,
            totalAmount: Number(order.total_amount),
          },
          user: {
            fullName: order.customer_name,
            email: order.customer_email,
          },
          payment: {
            amount: Number(payment.amount),
            method: payment.payment_method,
            transactionRef: payment.transaction_ref,
          },
        }).catch((err) => console.error("Payment confirmation email failed:", err));
      }
    } else {
      await client.query(
        `UPDATE payments
         SET payment_status = 'failed', updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND payment_status = 'pending'`,
        [payment.id]
      );
    }
    return { duplicate: false };
  });
};
module.exports = { listForOrder, initiate, handleWebhook };