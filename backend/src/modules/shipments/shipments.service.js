// Shipment business logic: admin CRUD plus status transitions that cascade
// into order status changes (picked_up -> order shipped, delivered -> order
// delivered).
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const ordersService = require("../orders/orders.service");
// Allowed shipment status transitions
const TRANSITIONS = {
  pending: ["picked_up"],
  picked_up: ["in_transit", "returned"],
  in_transit: ["out_for_delivery", "delivered", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: [],
  returned: [],
};
const COLUMNS = `s.id, s.order_id, o.order_number, s.carrier_name,
  s.tracking_number, s.status, s.shipped_at, s.delivered_at,
  s.created_at, s.updated_at`;
const escapeLike = (text) => text.replace(/[\\%_]/g, "\\$&");
const toShipment = (row) => ({
  id: row.id,
  orderId: row.order_id,
  orderNumber: row.order_number,
  carrierName: row.carrier_name,
  trackingNumber: row.tracking_number,
  status: row.status,
  shippedAt: row.shipped_at,
  deliveredAt: row.delivered_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});
const rethrowUnique = (err) => {
  if (err.code === "23505") {
    if (err.constraint && err.constraint.includes("tracking")) {
      throw ApiError.conflict("Tracking number is already in use");
    }
    throw ApiError.conflict("This order already has a shipment");
  }
  throw err;
};
// Fetches a shipment joined with its order number; accepts an optional client
const getById = async (shipmentId, db = pool) => {
  const { rows } = await db.query(
    `SELECT ${COLUMNS}
     FROM shipments s
     JOIN orders o ON o.id = s.order_id
     WHERE s.id = $1`,
    [shipmentId]
  );
  if (!rows[0]) throw ApiError.notFound("Shipment not found");
  return toShipment(rows[0]);
};
// Customer-facing view: verifies order ownership, then returns only tracking
// fields (no internal ids/status timestamps beyond shipped/delivered)
const getForCustomerOrder = async (userId, orderId) => {
  const { rows: orders } = await pool.query(
    `SELECT 1 FROM orders WHERE id = $1 AND user_id = $2`,
    [orderId, userId]
  );
  if (!orders[0]) throw ApiError.notFound("Order not found");
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}
     FROM shipments s
     JOIN orders o ON o.id = s.order_id
     WHERE s.order_id = $1`,
    [orderId]
  );
  if (!rows[0]) return null;
  const shipment = toShipment(rows[0]);
  return {
    carrierName: shipment.carrierName,
    trackingNumber: shipment.trackingNumber,
    status: shipment.status,
    shippedAt: shipment.shippedAt,
    deliveredAt: shipment.deliveredAt,
  };
};
const list = async ({ page, limit, status, search }) => {
  // Parameterized filters; search covers tracking number and order number
  const where = [];
  const values = [];
  if (status) {
    values.push(status);
    where.push(`s.status = $${values.length}`);
  }
  if (search) {
    values.push(`%${escapeLike(search)}%`);
    where.push(
      `(s.tracking_number ILIKE $${values.length}
        OR o.order_number ILIKE $${values.length})`
    );
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  values.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}, COUNT(*) OVER()::int AS total
     FROM shipments s
     JOIN orders o ON o.id = s.order_id
     ${whereSql}
     ORDER BY s.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return {
    shipments: rows.map(toShipment),
    pagination: { page, limit, total: rows[0]?.total ?? 0 },
  };
};
const create = async ({ orderId, carrierName, trackingNumber }) => {
  try {
    const shipmentId = await withTransaction(async (client) => {
      // Order row lock prevents two shipments being created concurrently
      const { rows: orders } = await client.query(
        `SELECT id, status FROM orders WHERE id = $1 FOR UPDATE`,
        [orderId]
      );
      if (!orders[0]) throw ApiError.notFound("Order not found");
      if (orders[0].status !== "processing") {
        throw ApiError.conflict(
          "A shipment can only be created for an order in processing status"
        );
      }
      const { rows } = await client.query(
        `INSERT INTO shipments (order_id, carrier_name, tracking_number)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [orderId, carrierName ?? null, trackingNumber ?? null]
      );
      return rows[0].id;
    });
    return getById(shipmentId);
  } catch (err) {
    return rethrowUnique(err);
  }
};
const updateDetails = async (shipmentId, { carrierName, trackingNumber }) => {
  // Dynamic UPDATE of whichever carrier/tracking fields were sent
  const sets = [];
  const values = [];
  if (carrierName !== undefined) {
    values.push(carrierName);
    sets.push(`carrier_name = $${values.length}`);
  }
  if (trackingNumber !== undefined) {
    values.push(trackingNumber);
    sets.push(`tracking_number = $${values.length}`);
  }
  values.push(shipmentId);
  try {
    const { rowCount } = await pool.query(
      `UPDATE shipments
       SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${values.length}
         AND status NOT IN ('delivered', 'returned')`,
      values
    );
    if (rowCount === 0) {
      await getById(shipmentId);
      throw ApiError.conflict("A completed shipment can no longer be edited");
    }
  } catch (err) {
    return rethrowUnique(err);
  }
  return getById(shipmentId);
};
const updateStatus = async (shipmentId, newStatus) => {
  await withTransaction(async (client) => {
    // FOR UPDATE serializes concurrent status updates on the same shipment
    const { rows } = await client.query(
      `SELECT id, order_id, status FROM shipments WHERE id = $1 FOR UPDATE`,
      [shipmentId]
    );
    const shipment = rows[0];
    if (!shipment) throw ApiError.notFound("Shipment not found");
    if (!TRANSITIONS[shipment.status].includes(newStatus)) {
      throw ApiError.conflict(
        `Cannot change shipment status from ${shipment.status} to ${newStatus}`
      );
    }
    // Timestamps are stamped on the transitions that produce them
    const sets = ["status = $1", "updated_at = CURRENT_TIMESTAMP"];
    if (newStatus === "picked_up") sets.push("shipped_at = CURRENT_TIMESTAMP");
    if (newStatus === "delivered") sets.push("delivered_at = CURRENT_TIMESTAMP");
    await client.query(
      `UPDATE shipments SET ${sets.join(", ")} WHERE id = $2`,
      [newStatus, shipmentId]
    );
    // Shipment milestones drive the parent order's status forward
    if (newStatus === "picked_up") {
      await ordersService.changeStatusWithClient(
        client,
        shipment.order_id,
        "shipped"
      );
    }
    if (newStatus === "delivered") {
      await ordersService.changeStatusWithClient(
        client,
        shipment.order_id,
        "delivered"
      );
    }
  });
  return getById(shipmentId);
};
module.exports = {
  list,
  getById,
  getForCustomerOrder,
  create,
  updateDetails,
  updateStatus,
};