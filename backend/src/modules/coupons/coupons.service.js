// Coupon business logic: admin CRUD plus validation/preview/redeem used by the
// checkout flow. Discount math is done in integer cents.
const { pool } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const cartService = require("../cart/cart.service");
// Columns returned for coupon rows (snake_case DB names)
const COLUMNS = `
  id, code, discount_type, discount_value, min_order_amount, max_discount,
  usage_limit, per_user_limit, used_count, starts_at, expires_at,
  is_active, created_at
`;
// Maps camelCase API fields to snake_case DB columns for dynamic UPDATEs
const FIELD_COLUMNS = {
  code: "code",
  discountType: "discount_type",
  discountValue: "discount_value",
  minOrderAmount: "min_order_amount",
  maxDiscount: "max_discount",
  usageLimit: "usage_limit",
  perUserLimit: "per_user_limit",
  startsAt: "starts_at",
  expiresAt: "expires_at",
  isActive: "is_active",
};
const toCents = (value) => Math.round(Number(value) * 100);
// Serializes a DB row into the camelCase API shape
const toCoupon = (row) => ({
  id: row.id,
  code: row.code,
  discountType: row.discount_type,
  discountValue: Number(row.discount_value),
  minOrderAmount: Number(row.min_order_amount),
  maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
  usageLimit: row.usage_limit,
  perUserLimit: row.per_user_limit,
  usedCount: row.used_count,
  startsAt: row.starts_at,
  expiresAt: row.expires_at,
  isActive: row.is_active,
  createdAt: row.created_at,
});
// Computes the discount in cents: percentage or fixed amount, capped by
// max_discount and never exceeding the subtotal
const calculateDiscount = (coupon, subtotal) => {
  const subtotalCents = toCents(subtotal);
  let discountCents =
    coupon.discount_type === "percentage"
      ? Math.round((subtotalCents * Number(coupon.discount_value)) / 100)
      : toCents(coupon.discount_value);
  if (coupon.max_discount !== null) {
    discountCents = Math.min(discountCents, toCents(coupon.max_discount));
  }
  return Math.min(discountCents, subtotalCents) / 100;
};
// Full coupon eligibility check: active flag, date window, global usage cap,
// minimum order amount, per-user limit, and a positive resulting discount.
// `lock` adds FOR UPDATE so order creation serializes concurrent redemptions.
const validateForOrder = async (
  db,
  { code, userId, subtotal, lock = false }
) => {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM coupons WHERE code = $1 ${lock ? "FOR UPDATE" : ""}`,
    [code.trim().toUpperCase()]
  );
  const coupon = rows[0];
  if (!coupon || !coupon.is_active) {
    throw ApiError.unprocessable("Invalid coupon code");
  }
  const now = new Date();
  if (coupon.starts_at && coupon.starts_at > now) {
    throw ApiError.unprocessable("This coupon is not active yet");
  }
  if (coupon.expires_at && coupon.expires_at <= now) {
    throw ApiError.unprocessable("This coupon has expired");
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    throw ApiError.unprocessable("This coupon has reached its usage limit");
  }
  if (toCents(subtotal) < toCents(coupon.min_order_amount)) {
    throw ApiError.unprocessable(
      `Minimum order amount for this coupon is ${Number(coupon.min_order_amount)}`
    );
  }
  if (coupon.per_user_limit !== null) {
    const { rows: usage } = await db.query(
      `SELECT COUNT(*)::int AS used
       FROM coupon_usages
       WHERE coupon_id = $1 AND user_id = $2`,
      [coupon.id, userId]
    );
    if (usage[0].used >= coupon.per_user_limit) {
      throw ApiError.unprocessable("You have already used this coupon");
    }
  }
  const discountAmount = calculateDiscount(coupon, subtotal);
  if (discountAmount <= 0) {
    throw ApiError.unprocessable("This coupon does not apply to this order");
  }
  return { coupon: toCoupon(coupon), discountAmount };
};
// Atomically increments used_count (guarded by the usage limit) and records
// the per-order usage row
const redeemCoupon = async (
  client,
  { couponId, userId, orderId, discountAmount }
) => {
  const { rowCount } = await client.query(
    `UPDATE coupons
     SET used_count = used_count + 1
     WHERE id = $1
       AND is_active = TRUE
       AND (usage_limit IS NULL OR used_count < usage_limit)`,
    [couponId]
  );
  if (rowCount === 0) {
    throw ApiError.unprocessable("This coupon has reached its usage limit");
  }
  await client.query(
    `INSERT INTO coupon_usages (coupon_id, user_id, order_id, discount_amount)
     VALUES ($1, $2, $3, $4)`,
    [couponId, userId, orderId, discountAmount]
  );
};
const previewForCart = async (userId, code) => {
  const cart = await cartService.getCart(userId);
  if (cart.items.length === 0) throw ApiError.badRequest("Your cart is empty");
  const { coupon, discountAmount } = await validateForOrder(pool, {
    code,
    userId,
    subtotal: cart.subtotal,
  });
  return {
    coupon: {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
    },
    subtotal: cart.subtotal,
    discountAmount,
    totalAfterDiscount: (toCents(cart.subtotal) - toCents(discountAmount)) / 100,
  };
};
const list = async ({ page, limit, isActive, search }) => {
  // Builds a parameterized WHERE clause; search escapes ILIKE wildcards
  const where = [];
  const values = [];
  if (isActive !== undefined) {
    values.push(isActive);
    where.push(`is_active = $${values.length}`);
  }
  if (search) {
    values.push(`%${search.replace(/[\\%_]/g, "\\$&")}%`);
    where.push(`code ILIKE $${values.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const { rows: totals } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM coupons ${whereSql}`,
    values
  );
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}
     FROM coupons
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, limit, (page - 1) * limit]
  );
  return {
    coupons: rows.map(toCoupon),
    pagination: { page, limit, total: totals[0].total },
  };
};
const listPublicOffers = async () => {
  const { rows } = await pool.query(
    `SELECT code, discount_type, discount_value, min_order_amount, max_discount
     FROM coupons
     WHERE is_active = TRUE
       AND (starts_at IS NULL OR starts_at <= CURRENT_TIMESTAMP)
       AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
       AND (usage_limit IS NULL OR used_count < usage_limit)
     ORDER BY created_at DESC`
  );
  return rows.map((row) => ({
    code: row.code,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minOrderAmount: Number(row.min_order_amount),
    maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
  }));
};
const getById = async (id) => {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM coupons WHERE id = $1`,
    [id]
  );
  if (!rows[0]) throw ApiError.notFound("Coupon not found");
  return toCoupon(rows[0]);
};
const create = async (data) => {
  try {
    const { rows } = await pool.query(
      `INSERT INTO coupons
         (code, discount_type, discount_value, min_order_amount, max_discount,
          usage_limit, per_user_limit, starts_at, expires_at, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${COLUMNS}`,
      [
        data.code,
        data.discountType,
        data.discountValue,
        data.minOrderAmount ?? 0,
        data.maxDiscount ?? null,
        data.usageLimit ?? null,
        data.perUserLimit ?? null,
        data.startsAt ?? null,
        data.expiresAt ?? null,
        data.isActive ?? true,
      ]
    );
    return toCoupon(rows[0]);
  } catch (err) {
    if (err.code === "23505") {
      throw ApiError.conflict("Coupon code already exists");
    }
    throw err;
  }
};
const update = async (id, data) => {
  const sets = [];
  const values = [];
  for (const [key, column] of Object.entries(FIELD_COLUMNS)) {
    if (data[key] !== undefined) {
      values.push(data[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  values.push(id);
  try {
    const { rows } = await pool.query(
      `UPDATE coupons
       SET ${sets.join(", ")}
       WHERE id = $${values.length}
       RETURNING ${COLUMNS}`,
      values
    );
    if (!rows[0]) throw ApiError.notFound("Coupon not found");
    return toCoupon(rows[0]);
  } catch (err) {
    if (err.code === "23505") {
      throw ApiError.conflict("Coupon code already exists");
    }
    throw err;
  }
};
const remove = async (id) => {
  try {
    const { rowCount } = await pool.query(`DELETE FROM coupons WHERE id = $1`, [
      id,
    ]);
    if (rowCount === 0) throw ApiError.notFound("Coupon not found");
  } catch (err) {
    // 23503 = FK violation: coupon_usages rows still reference this coupon
    if (err.code === "23503") {
      throw ApiError.conflict(
        "This coupon has been used and cannot be deleted. Deactivate it instead"
      );
    }
    throw err;
  }
};
module.exports = {
  list,
  listPublicOffers,
  getById,
  create,
  update,
  remove,
  previewForCart,
  validateForOrder,
  redeemCoupon,
  calculateDiscount,
};