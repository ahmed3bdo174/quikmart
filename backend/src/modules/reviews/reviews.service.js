// Review business logic: paginated listing with rating summary, verified-
// purchase-gated creation, owner edits, and owner-or-moderator deletion.
const { pool } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
// When true, only customers with a delivered order containing the product
// may review it
const REQUIRE_VERIFIED_PURCHASE = true;
// Shows only the author's first name for privacy
const toReview = (row) => ({
  id: row.id,
  rating: row.rating,
  comment: row.comment,
  createdAt: row.created_at,
  author: row.full_name ? row.full_name.split(" ")[0] : undefined,
});
const assertProductExists = async (productId) => {
  // Only active products accept reviews
  const { rowCount } = await pool.query(
    `SELECT 1 FROM products WHERE id = $1 AND is_active = TRUE`,
    [productId]
  );
  if (rowCount === 0) throw ApiError.notFound("Product not found");
};
// Verified purchase = the user has a delivered order containing the product
const hasPurchased = async (userId, productId) => {
  const { rowCount } = await pool.query(
    `SELECT 1
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = $1 AND oi.product_id = $2 AND o.status = 'delivered'
     LIMIT 1`,
    [userId, productId]
  );
  return rowCount > 0;
};
// Checks the reviews.moderate admin permission directly
const canModerate = async (userId) => {
  const { rowCount } = await pool.query(
    `SELECT 1
     FROM admin_permissions ap
     JOIN permissions p ON p.id = ap.permission_id
     WHERE ap.user_id = $1 AND p.code = 'reviews.moderate'
     LIMIT 1`,
    [userId]
  );
  return rowCount > 0;
};
const listForProduct = async (productId, { page, limit }) => {
  await assertProductExists(productId);
  // One aggregate query computes count, average and the 1-5 star histogram
  const { rows: summaryRows } = await pool.query(
    `SELECT COUNT(*)::int AS count,
            COALESCE(ROUND(AVG(rating), 2), 0) AS average,
            COUNT(*) FILTER (WHERE rating = 1)::int AS r1,
            COUNT(*) FILTER (WHERE rating = 2)::int AS r2,
            COUNT(*) FILTER (WHERE rating = 3)::int AS r3,
            COUNT(*) FILTER (WHERE rating = 4)::int AS r4,
            COUNT(*) FILTER (WHERE rating = 5)::int AS r5
     FROM reviews WHERE product_id = $1`,
    [productId]
  );
  const s = summaryRows[0];
  const { rows } = await pool.query(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1
     ORDER BY r.created_at DESC
     LIMIT $2 OFFSET $3`,
    [productId, limit, (page - 1) * limit]
  );
  return {
    reviews: rows.map(toReview),
    summary: {
      count: s.count,
      average: Number(s.average),
      distribution: { 1: s.r1, 2: s.r2, 3: s.r3, 4: s.r4, 5: s.r5 },
    },
    pagination: { page, limit, total: s.count },
  };
};
const create = async (userId, productId, { rating, comment }) => {
  await assertProductExists(productId);
  if (REQUIRE_VERIFIED_PURCHASE && !(await hasPurchased(userId, productId))) {
    throw ApiError.forbidden(
      "You can only review products from your delivered orders"
    );
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO reviews (user_id, product_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING id, rating, comment, created_at`,
      [userId, productId, rating, comment ?? null]
    );
    return toReview(rows[0]);
  } catch (err) {
    // 23505 = unique violation: one review per user per product
    if (err.code === "23505") {
      throw ApiError.conflict("You have already reviewed this product");
    }
    throw err;
  }
};
const update = async (userId, reviewId, { rating, comment }) => {
  // Builds a dynamic UPDATE from whichever fields were sent
  const sets = [];
  const values = [];
  if (rating !== undefined) {
    values.push(rating);
    sets.push(`rating = $${values.length}`);
  }
  if (comment !== undefined) {
    values.push(comment);
    sets.push(`comment = $${values.length}`);
  }
  values.push(reviewId, userId);
  const { rows } = await pool.query(
    `UPDATE reviews
     SET ${sets.join(", ")}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, rating, comment, created_at`,
    values
  );
  if (!rows[0]) throw ApiError.notFound("Review not found");
  return toReview(rows[0]);
};
const remove = async (user, reviewId) => {
  const { rows } = await pool.query(
    `SELECT user_id FROM reviews WHERE id = $1`,
    [reviewId]
  );
  if (!rows[0]) throw ApiError.notFound("Review not found");
  // Owners can delete their own; admins need the reviews.moderate permission
  if (rows[0].user_id !== user.id) {
    const allowed = user.role === "admin" && (await canModerate(user.id));
    if (!allowed) throw ApiError.forbidden("You cannot delete this review");
  }
  await pool.query(`DELETE FROM reviews WHERE id = $1`, [reviewId]);
};
module.exports = { listForProduct, create, update, remove };