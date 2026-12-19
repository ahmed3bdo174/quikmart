// Order business logic: checkout (cart -> order + stock decrement + payment
// record), listing, customer/admin status transitions, cancellation restock,
// and expiry of unpaid online orders.
const crypto = require("crypto");
const env = require("../../config/env");
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const { clearCartWithClient } = require("../cart/cart.service");
const couponsService = require("../coupons/coupons.service");
const settingsService = require("../admin/settings.service");
const orderEmail = require("./orders.email");
const toCents = (value) => Math.round(Number(value) * 100);
const money = (cents) => (cents / 100).toFixed(2);
// OWASP: Escape LIKE wildcards AND strip dangerous characters
const escapeLike = (text) => {
  const sanitized = text
    .replace(/[<>"';&|$`\\]/g, "")
    .replace(/[%_]/g, "\\$&");
  return sanitized;
};
// Allowed status transitions; anything not listed is rejected
const TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["returned"],
  returned: ["refunded"],
  cancelled: ["refunded"],
  refunded: [],
};
// Customers may only cancel while the order is early in its lifecycle
const CUSTOMER_CANCELLABLE = ["pending", "confirmed"];
// Human-friendly unique order number: date + random hex suffix
const generateOrderNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `ORD-${date}-${suffix}`;
};
const toOrderSummary = (row) => ({
  id: row.id,
  orderNumber: row.order_number,
  status: row.status,
  totalAmount: Number(row.total_amount),
  itemsCount: row.items_count,
  paymentMethod: row.payment_method,
  paymentStatus: row.payment_status,
  createdAt: row.created_at,
  customer: row.customer_email
    ? { name: row.customer_name, email: row.customer_email }
    : undefined,
});
// Loads a full order (header + items + payments + coupon) as the API shape.
// Pass userId to enforce ownership.
const getOrderDetail = async (db, orderId, { userId } = {}) => {
  const params = [orderId];
  let where = "o.id = $1";
  if (userId) {
    params.push(userId);
    where += " AND o.user_id = $2";
  }
  const { rows } = await db.query(
    `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE ${where}`,
    params
  );
  const order = rows[0];
  if (!order) throw ApiError.notFound("Order not found");
  const { rows: items } = await db.query(
    `SELECT oi.id, oi.product_id, oi.variant_id, oi.product_title_snapshot, 
            oi.sku_snapshot, oi.unit_price, oi.quantity, oi.line_total,
            p.slug AS product_slug,
            pi.image_url
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     LEFT JOIN LATERAL (
       SELECT image_url
       FROM product_images pi
       WHERE pi.product_id = p.id
         AND pi.is_primary
         AND (pi.variant_id = oi.variant_id OR pi.variant_id IS NULL)
       ORDER BY (pi.variant_id IS NULL)
       LIMIT 1
     ) pi ON TRUE
     WHERE oi.order_id = $1
     ORDER BY oi.product_title_snapshot, oi.id`,
    [orderId]
  );
  const { rows: payments } = await db.query(
    `SELECT id, payment_method, payment_status, provider, transaction_ref,
            amount, paid_at, created_at
     FROM payments
     WHERE order_id = $1
     ORDER BY created_at DESC`,
    [orderId]
  );
  const { rows: coupons } = await db.query(
    `SELECT c.code, cu.discount_amount
     FROM coupon_usages cu
     JOIN coupons c ON c.id = cu.coupon_id
     WHERE cu.order_id = $1`,
    [orderId]
  );
  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    subtotal: Number(order.subtotal),
    discountTotal: Number(order.discount_total),
    shippingFee: Number(order.shipping_fee),
    totalAmount: Number(order.total_amount),
    shippingAddress: order.shipping_address,
    shippingPhone: order.shipping_phone,
    notes: order.notes,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    customer: {
      id: order.user_id,
      name: order.customer_name,
      email: order.customer_email,
    },
    coupon: coupons[0]
      ? { code: coupons[0].code, discountAmount: Number(coupons[0].discount_amount) }
      : null,
    items: items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      variantId: item.variant_id,
      title: item.product_title_snapshot,
      slug: item.product_slug,
      sku: item.sku_snapshot,
      imageUrl: item.image_url,
      unitPrice: Number(item.unit_price),
      quantity: item.quantity,
      lineTotal: Number(item.line_total),
    })),
    payments: payments.map((payment) => ({
      id: payment.id,
      method: payment.payment_method,
      status: payment.payment_status,
      provider: payment.provider,
      transactionRef: payment.transaction_ref,
      amount: Number(payment.amount),
      paidAt: payment.paid_at,
      createdAt: payment.created_at,
    })),
  };
};
// Checkout: locks the cart, validates items/address/phone, applies coupon and
// shipping rules, writes order + items + payment, decrements stock, redeems
// the coupon, and clears the cart — all in one transaction.
const createOrder = async (userId, input) => {
  return withTransaction(async (client) => {
    // Locking the cart row serializes concurrent checkouts for this user
    const { rows: carts } = await client.query(
      `SELECT id FROM carts WHERE user_id = $1 FOR UPDATE`,
      [userId]
    );
    if (!carts[0]) throw ApiError.badRequest("Your cart is empty");
    const { rows: items } = await client.query(
      `SELECT ci.product_id, ci.variant_id, ci.quantity,
              p.title, p.is_active AS product_active, p.has_variants,
              p.sku AS product_sku,
              v.variant_name, v.sku AS variant_sku, v.is_active AS variant_active,
              COALESCE(v.price, p.price) AS unit_price
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       LEFT JOIN product_variants v ON v.id = ci.variant_id
       WHERE ci.cart_id = $1
       ORDER BY ci.product_id, ci.variant_id NULLS FIRST`,
      [carts[0].id]
    );
    if (items.length === 0) throw ApiError.badRequest("Your cart is empty");
    // Reject the whole order if any line is inactive/discontinued
    const unavailable = items
      .filter(
        (item) =>
          !item.product_active ||
          (item.has_variants && !item.variant_id) ||
          (item.variant_id && !item.variant_active)
      )
      .map((item) => ({
        productId: item.product_id,
        variantId: item.variant_id,
        title: item.title,
      }));
    if (unavailable.length > 0) {
      throw ApiError.conflict(
        "Some items in your cart are no longer available",
        unavailable
      );
    }
    let shippingAddress;
    let phone;
    
    // Handle saved address (addressId) or new address (shippingAddress object)
    if (input.addressId) {
      const { rows: addresses } = await client.query(
        `SELECT address_line, city, country, postal_code
         FROM addresses WHERE id = $1 AND user_id = $2`,
        [input.addressId, userId]
      );
      if (!addresses[0]) throw ApiError.badRequest("Address not found");
      const address = addresses[0];
      shippingAddress = [
        address.address_line,
        address.city,
        address.country,
        address.postal_code,
      ]
        .filter(Boolean)
        .join(", ");
      
      const { rows: users } = await client.query(
        `SELECT phone FROM users WHERE id = $1`,
        [userId]
      );
      phone = input.phone ?? users[0]?.phone;
    } else if (input.shippingAddress) {
      // New address provided inline
      const addr = input.shippingAddress;
      shippingAddress = [
        addr.line1,
        addr.line2,
        addr.city,
        addr.governorate,
        addr.postalCode,
      ]
        .filter(Boolean)
        .join(", ");
      phone = addr.phone;
    } else {
      throw ApiError.badRequest("Either addressId or shippingAddress is required");
    }
    
    if (!phone) throw ApiError.badRequest("Phone number is required");
    const lines = items.map((item) => {
      const unitCents = toCents(item.unit_price);
      return { ...item, unitCents, lineCents: unitCents * item.quantity };
    });
    const subtotalCents = lines.reduce((sum, line) => sum + line.lineCents, 0);
    let coupon = null;
    let discountCents = 0;
    // Coupon is validated with a row lock so concurrent orders can't overspend it
    if (input.couponCode) {
      const result = await couponsService.validateForOrder(client, {
        code: input.couponCode,
        userId,
        subtotal: subtotalCents / 100,
        lock: true,
      });
      coupon = result.coupon;
      discountCents = toCents(result.discountAmount);
    }
    const netCents = subtotalCents - discountCents;
    // Fetch shipping and COD fee settings from database
    const [shippingFeeSetting, freeShippingThresholdSetting, codFeeSetting] = await Promise.all([
      settingsService.getSetting("shipping_fee"),
      settingsService.getSetting("free_shipping_threshold"),
      settingsService.getSetting("cod_fee"),
    ]);
    const shippingFee = Number(shippingFeeSetting ?? env.shipping.fee);
    const freeShippingThreshold = Number(freeShippingThresholdSetting ?? env.shipping.freeThreshold);
    const codFee = Number(codFeeSetting ?? 0);
    
    // Free shipping above the configured threshold, otherwise flat fee
    const shippingCents =
      netCents >= toCents(freeShippingThreshold)
        ? 0
        : toCents(shippingFee);
    
    // Add COD fee if payment method is cash on delivery
    const codFeeCents = input.paymentMethod === "cod" ? toCents(codFee) : 0;
    
    const totalCents = netCents + shippingCents + codFeeCents;
    const { rows: orders } = await client.query(
      `INSERT INTO orders
         (order_number, user_id, subtotal, discount_total, shipping_fee,
          total_amount, shipping_address, shipping_phone, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        generateOrderNumber(),
        userId,
        money(subtotalCents),
        money(discountCents),
        money(shippingCents + codFeeCents), // Include COD fee in shipping_fee for simplicity
        money(totalCents),
        shippingAddress,
        phone,
        input.notes ?? null,
      ]
    );
    const orderId = orders[0].id;
    for (const line of lines) {
      const title = line.variant_name
        ? `${line.title} (${line.variant_name})`
        : line.title;
      await client.query(
        `INSERT INTO order_items
           (order_id, product_id, product_title_snapshot, variant_id,
            sku_snapshot, unit_price, quantity, line_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          orderId,
          line.product_id,
          title.slice(0, 200),
          line.variant_id,
          line.variant_sku ?? line.product_sku ?? null,
          money(line.unitCents),
          line.quantity,
          money(line.lineCents),
        ]
      );
      // Guarded decrement: fails if stock dropped below the ordered quantity
      // since the cart was last validated (prevents overselling)
      const { rowCount } = line.variant_id
        ? await client.query(
            `UPDATE product_variants
             SET stock_quantity = stock_quantity - $1
             WHERE id = $2 AND stock_quantity >= $1`,
            [line.quantity, line.variant_id]
          )
        : await client.query(
            `UPDATE products
             SET stock_quantity = stock_quantity - $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2 AND stock_quantity >= $1`,
            [line.quantity, line.product_id]
          );
      if (rowCount === 0) {
        throw ApiError.conflict(
          `"${line.title}" is out of stock or has insufficient quantity`
        );
      }
    }
    if (coupon) {
      await couponsService.redeemCoupon(client, {
        couponId: coupon.id,
        userId,
        orderId,
        discountAmount: money(discountCents),
      });
    }
    // payment_method/provider recorded on a pending payment row; provider is
    // only set for online payments
    await client.query(
      `INSERT INTO payments (order_id, payment_method, provider, amount)
       VALUES ($1, $2, $3, $4)`,
      [
        orderId,
        input.paymentMethod,
        input.paymentMethod === "online" ? env.payment.provider : null,
        money(totalCents),
      ]
    );
    await clearCartWithClient(client, userId);
    const orderDetail = await getOrderDetail(client, orderId);
    
    // Send order confirmation email (async, don't block response)
    const { rows: userRows } = await client.query(
      `SELECT id, full_name, email FROM users WHERE id = $1`,
      [userId]
    );
    if (userRows[0]) {
      orderEmail.sendOrderConfirmation({
        order: orderDetail,
        items: orderDetail.items,
        user: userRows[0],
      }).catch((err) => console.error("Order confirmation email failed:", err));
    }
    
    return orderDetail;
  });
};
const list = async ({
  userId,
  status,
  search,
  from,
  to,
  page,
  limit,
}) => {
  // Builds a parameterized WHERE clause; userId scopes results for customers
  const where = [];
  const values = [];
  if (userId) {
    values.push(userId);
    where.push(`o.user_id = $${values.length}`);
  }
  if (status) {
    values.push(status);
    where.push(`o.status = $${values.length}`);
  }
  if (search) {
    values.push(`%${escapeLike(search)}%`);
    const searchParam = `$${values.length}`;
    where.push(
      `(
        o.order_number ILIKE ${searchParam}
        OR o.status ILIKE ${searchParam}
        OR COALESCE(o.shipping_address, '') ILIKE ${searchParam}
        OR COALESCE(o.shipping_phone, '') ILIKE ${searchParam}
        OR COALESCE(o.notes, '') ILIKE ${searchParam}
        OR u.full_name ILIKE ${searchParam}
        OR u.email ILIKE ${searchParam}
        OR EXISTS (
          SELECT 1
          FROM order_items oi
          LEFT JOIN products p ON p.id = oi.product_id
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE oi.order_id = o.id
            AND (
              oi.product_title_snapshot ILIKE ${searchParam}
              OR COALESCE(oi.sku_snapshot, '') ILIKE ${searchParam}
              OR COALESCE(p.title, '') ILIKE ${searchParam}
              OR COALESCE(c.name, '') ILIKE ${searchParam}
            )
        )
        OR EXISTS (
          SELECT 1 FROM payments pay
          WHERE pay.order_id = o.id
            AND (
              pay.payment_method ILIKE ${searchParam}
              OR pay.payment_status ILIKE ${searchParam}
              OR COALESCE(pay.provider, '') ILIKE ${searchParam}
              OR COALESCE(pay.transaction_ref, '') ILIKE ${searchParam}
            )
        )
        OR EXISTS (
          SELECT 1
          FROM coupon_usages cu
          JOIN coupons cp ON cp.id = cu.coupon_id
          WHERE cu.order_id = o.id AND cp.code ILIKE ${searchParam}
        )
      )`
    );
  }
  if (from) {
    values.push(from);
    where.push(`o.created_at >= $${values.length}`);
  }
  if (to) {
    values.push(to);
    where.push(`o.created_at <= $${values.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  values.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT o.id, o.order_number, o.status, o.total_amount, o.created_at,
            u.full_name AS customer_name, u.email AS customer_email,
            COALESCE(ic.items_count, 0)::int AS items_count,
            p.payment_status,
            p.payment_method,
            COUNT(*) OVER()::int AS total
     FROM orders o
     JOIN users u ON u.id = o.user_id
     LEFT JOIN LATERAL (
       SELECT SUM(quantity) AS items_count
       FROM order_items WHERE order_id = o.id
     ) ic ON TRUE
     LEFT JOIN LATERAL (
       SELECT payment_status, payment_method
       FROM payments
       WHERE order_id = o.id
       ORDER BY (payment_status = 'paid') DESC, created_at DESC
       LIMIT 1
     ) p ON TRUE
     ${whereSql}
     ORDER BY o.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  // Customer-facing lists hide the customer identity fields
  const includeCustomer = !userId;
  return {
    orders: rows.map((row) =>
      toOrderSummary(includeCustomer ? row : { ...row, customer_email: null })
    ),
    pagination: { page, limit, total: rows[0]?.total ?? 0 },
  };
};
// Reverses the side effects of a placed order: restocks items, frees the
// coupon usage, and fails any pending payment. Called on cancellation.
const releaseOrderResources = async (client, orderId) => {
  const { rows: items } = await client.query(
    `SELECT product_id, variant_id, quantity
     FROM order_items
     WHERE order_id = $1
     ORDER BY product_id, variant_id NULLS FIRST`,
    [orderId]
  );
  for (const item of items) {
    if (item.variant_id) {
      await client.query(
        `UPDATE product_variants SET stock_quantity = stock_quantity + $1
         WHERE id = $2`,
        [item.quantity, item.variant_id]
      );
    } else {
      await client.query(
        `UPDATE products
         SET stock_quantity = stock_quantity + $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [item.quantity, item.product_id]
      );
    }
  }
  const { rows: usages } = await client.query(
    `DELETE FROM coupon_usages WHERE order_id = $1 RETURNING coupon_id`,
    [orderId]
  );
  if (usages[0]) {
    await client.query(
      `UPDATE coupons SET used_count = GREATEST(used_count - 1, 0)
       WHERE id = $1`,
      [usages[0].coupon_id]
    );
  }
  await client.query(
    `UPDATE payments
     SET payment_status = 'failed', updated_at = CURRENT_TIMESTAMP
     WHERE order_id = $1 AND payment_status = 'pending'`,
    [orderId]
  );
};
// Marks the paid payment as refunded, preserving the original paid_at in metadata
const refundPayment = async (client, orderId) => {
  const { rows } = await client.query(
    `SELECT id, paid_at FROM payments
     WHERE order_id = $1 AND payment_status = 'paid'
     FOR UPDATE`,
    [orderId]
  );
  if (!rows[0]) {
    throw ApiError.badRequest("This order has no paid payment to refund");
  }
  await client.query(
    `UPDATE payments
     SET payment_status = 'refunded',
         paid_at = NULL,
         metadata = metadata || $2::jsonb,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [
      rows[0].id,
      JSON.stringify({
        refundedAt: new Date().toISOString(),
        originalPaidAt: rows[0].paid_at,
      }),
    ]
  );
};
// Guards against confirming an online order before its payment completed
const assertOnlinePaymentCompleted = async (client, orderId) => {
  const { rows } = await client.query(
    `SELECT
       EXISTS (SELECT 1 FROM payments
               WHERE order_id = $1 AND payment_method = 'online') AS is_online,
       EXISTS (SELECT 1 FROM payments
               WHERE order_id = $1 AND payment_status = 'paid') AS is_paid`,
    [orderId]
  );
  if (rows[0].is_online && !rows[0].is_paid) {
    throw ApiError.conflict("Online payment has not been completed yet");
  }
};
// Applies a status transition plus its side effects (payment checks,
// restock on cancel, refund on refund, COD auto-pay on delivery)
const applyStatusChange = async (client, order, newStatus) => {
  if (!TRANSITIONS[order.status].includes(newStatus)) {
    throw ApiError.conflict(
      `Cannot change order status from ${order.status} to ${newStatus}`
    );
  }
  if (newStatus === "confirmed") {
    await assertOnlinePaymentCompleted(client, order.id);
  }
  if (newStatus === "cancelled") {
    await releaseOrderResources(client, order.id);
  }
  if (newStatus === "refunded") {
    await refundPayment(client, order.id);
  }
  if (newStatus === "delivered") {
    await client.query(
      `UPDATE payments
       SET payment_status = 'paid', paid_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE order_id = $1 AND payment_method = 'cod'
         AND payment_status = 'pending'`,
      [order.id]
    );
  }
  await client.query(
    `UPDATE orders SET status = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [newStatus, order.id]
  );
};
// SELECT ... FOR UPDATE on the order row serializes concurrent status changes
const lockOrder = async (client, orderId, userId) => {
  const params = [orderId];
  let where = "id = $1";
  if (userId) {
    params.push(userId);
    where += " AND user_id = $2";
  }
  const { rows } = await client.query(
    `SELECT id, status FROM orders WHERE ${where} FOR UPDATE`,
    params
  );
  if (!rows[0]) throw ApiError.notFound("Order not found");
  return rows[0];
};
const cancelByCustomer = async (userId, orderId) => {
  return withTransaction(async (client) => {
    const order = await lockOrder(client, orderId, userId);
    if (!CUSTOMER_CANCELLABLE.includes(order.status)) {
      throw ApiError.conflict("This order can no longer be cancelled");
    }
    await applyStatusChange(client, order, "cancelled");
    return getOrderDetail(client, orderId, { userId });
  });
};
const changeStatusWithClient = async (client, orderId, newStatus) => {
  const order = await lockOrder(client, orderId);
  await applyStatusChange(client, order, newStatus);
};
const updateStatus = async (orderId, newStatus) => {
  const result = await withTransaction(async (client) => {
    const order = await lockOrder(client, orderId);
    const oldStatus = order.status;
    await applyStatusChange(client, order, newStatus);
    const orderDetail = await getOrderDetail(client, orderId);
    
    // Send order status update email (async, don't block response)
    const { rows: userRows } = await client.query(
      `SELECT id, full_name, email FROM users WHERE id = $1`,
      [order.user_id]
    );
    if (userRows[0] && oldStatus !== newStatus) {
      orderEmail.sendOrderStatusUpdate({
        order: orderDetail,
        user: userRows[0],
        oldStatus,
        newStatus,
      }).catch((err) => console.error("Order status update email failed:", err));
    }
    
    return orderDetail;
  });
  return result;
};
// Job entry point: cancels pending online orders that were never paid within
// the configured timeout. Each order is re-checked inside its own transaction
// so a payment landing mid-sweep isn't clobbered.
const expireUnpaidOnlineOrders = async ({ olderThanMinutes, limit = 50 }) => {
  const { rows } = await pool.query(
    `SELECT o.id
     FROM orders o
     WHERE o.status = 'pending'
       AND o.created_at < CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 minute')
       AND EXISTS (SELECT 1 FROM payments p
                   WHERE p.order_id = o.id AND p.payment_method = 'online')
       AND NOT EXISTS (SELECT 1 FROM payments p
                       WHERE p.order_id = o.id AND p.payment_status = 'paid')
     ORDER BY o.created_at
     LIMIT $2`,
    [olderThanMinutes, limit]
  );
  let cancelled = 0;
  for (const { id } of rows) {
    try {
      const done = await withTransaction(async (client) => {
        const order = await lockOrder(client, id);
        if (order.status !== "pending") return false;
        const { rowCount } = await client.query(
          `SELECT 1 FROM payments
           WHERE order_id = $1 AND payment_status = 'paid'`,
          [id]
        );
        if (rowCount > 0) return false;
        await applyStatusChange(client, order, "cancelled");
        return true;
      });
      if (done) cancelled += 1;
    } catch (err) {
      console.error(`Failed to expire order ${id}:`, err.message);
    }
  }
  return { cancelled };
};
const getForUser = (userId, orderId) =>
  getOrderDetail(pool, orderId, { userId });
const getAny = (orderId) => getOrderDetail(pool, orderId);
module.exports = {
  createOrder,
  list,
  getForUser,
  getAny,
  cancelByCustomer,
  updateStatus,
  changeStatusWithClient,
  expireUnpaidOnlineOrders,
};