// Wishlist business logic: lists items with live product/variant pricing,
// stock and primary image; add is idempotent; remove is owner-scoped.
const { pool } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
// Safety cap so a wishlist can't grow unbounded
const MAX_ITEMS = 200;
const list = async (userId) => {
  // One query resolves each item's display data: price prefers the variant's
  // price (or min active-variant price for variant products), stock is summed
  // across variants when applicable, and the image prefers variant-specific
  // then falls back to the product's primary image
  const { rows } = await pool.query(
    `SELECT wi.id, wi.product_id, wi.variant_id, wi.created_at,
            p.title, p.slug, p.has_variants, p.is_active AS product_active,
            v.variant_name, v.is_active AS variant_active,
            CASE WHEN wi.variant_id IS NULL AND p.has_variants
                 THEN COALESCE(vs.min_price, p.price)
                 ELSE COALESCE(v.price, p.price) END AS price,
            (CASE WHEN wi.variant_id IS NOT NULL THEN v.stock_quantity
                  WHEN p.has_variants
                  THEN COALESCE(vs.stock, 0)
                  ELSE p.stock_quantity END)::int AS stock,
            pi.image_url
     FROM wishlist_items wi
     JOIN products p ON p.id = wi.product_id
     LEFT JOIN product_variants v ON v.id = wi.variant_id
     LEFT JOIN LATERAL (
       SELECT MIN(COALESCE(pv.price, p.price)) AS min_price,
              SUM(pv.stock_quantity) AS stock
       FROM product_variants pv
       WHERE pv.product_id = p.id AND pv.is_active
     ) vs ON p.has_variants = TRUE
     LEFT JOIN LATERAL (
       SELECT image_url
       FROM product_images pi
       WHERE pi.product_id = p.id
         AND pi.is_primary
         AND (pi.variant_id = wi.variant_id OR pi.variant_id IS NULL)
       ORDER BY (pi.variant_id IS NULL)
       LIMIT 1
     ) pi ON TRUE
     WHERE wi.user_id = $1
     ORDER BY wi.created_at DESC, wi.id`,
    [userId]
  );
  // `available` drives whether the UI offers "add to cart" vs "unavailable"
  return rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    variantId: row.variant_id,
    title: row.title,
    slug: row.slug,
    variantName: row.variant_name,
    imageUrl: row.image_url,
    price: Number(row.price),
    hasVariants: row.has_variants,
    inStock: row.stock > 0,
    available:
      row.product_active &&
      (row.variant_id === null || row.variant_active) &&
      row.stock > 0,
    addedAt: row.created_at,
  }));
};
// Validates the product/variant pair, enforces MAX_ITEMS, then inserts.
// The ON CONFLICT DO NOTHING + re-select makes re-adding idempotent.
const add = async (userId, { productId, variantId }) => {
  const variant = variantId ?? null;
  const { rows: products } = await pool.query(
    `SELECT has_variants, is_active FROM products WHERE id = $1`,
    [productId]
  );
  if (!products[0] || !products[0].is_active) {
    throw ApiError.notFound("Product not found");
  }
  if (variant) {
    if (!products[0].has_variants) {
      throw ApiError.badRequest("This product has no variants");
    }
    const { rowCount } = await pool.query(
      `SELECT 1 FROM product_variants
       WHERE id = $1 AND product_id = $2 AND is_active = TRUE`,
      [variant, productId]
    );
    if (rowCount === 0) throw ApiError.notFound("Variant not found");
  }
  const { rows: counts } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM wishlist_items WHERE user_id = $1`,
    [userId]
  );
  if (counts[0].total >= MAX_ITEMS) {
    throw ApiError.badRequest(`Wishlist is limited to ${MAX_ITEMS} items`);
  }
  const { rows: inserted } = await pool.query(
    `INSERT INTO wishlist_items (user_id, product_id, variant_id)
     VALUES ($1, $2, $3)
     ON CONFLICT ON CONSTRAINT uq_wishlist_user_product_variant DO NOTHING
     RETURNING id`,
    [userId, productId, variant]
  );
  if (inserted[0]) {
    return { id: inserted[0].id, productId, variantId: variant, created: true };
  }
  const { rows: existing } = await pool.query(
    `SELECT id FROM wishlist_items
     WHERE user_id = $1 AND product_id = $2
       AND variant_id IS NOT DISTINCT FROM $3::uuid`,
    [userId, productId, variant]
  );
  return { id: existing[0].id, productId, variantId: variant, created: false };
};
const remove = async (userId, itemId) => {
  // user_id in the WHERE clause prevents deleting another user's item
  const { rowCount } = await pool.query(
    `DELETE FROM wishlist_items WHERE id = $1 AND user_id = $2`,
    [itemId, userId]
  );
  if (rowCount === 0) throw ApiError.notFound("Wishlist item not found");
};
module.exports = { list, add, remove };