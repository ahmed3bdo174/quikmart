// Shopping cart business logic: item add/update/remove with stock validation,
// plus price/availability computation. All writes run in transactions.
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const { MAX_LINE_QUANTITY } = require("./cart.validation");
// Prices are stored as decimal; convert to integer cents to avoid float drift
const toCents = (value) => Math.round(Number(value) * 100);
// Single query that loads cart items joined with product/variant pricing,
// stock, active flags, and the primary image
const CART_ITEMS_SQL = `
  SELECT ci.id,
         ci.product_id,
         ci.variant_id,
         ci.quantity,
         p.title,
         p.slug,
         p.is_active AS product_active,
         v.variant_name,
         v.is_active AS variant_active,
         COALESCE(v.sku, p.sku) AS sku,
         COALESCE(v.price, p.price) AS unit_price,
         CASE WHEN ci.variant_id IS NULL
              THEN p.stock_quantity
              ELSE v.stock_quantity END AS stock,
         pi.image_url
  FROM carts c
  JOIN cart_items ci ON ci.cart_id = c.id
  JOIN products p ON p.id = ci.product_id
  LEFT JOIN product_variants v ON v.id = ci.variant_id
  LEFT JOIN LATERAL (
    SELECT image_url
    FROM product_images pi
    WHERE pi.product_id = p.id
      AND pi.is_primary
      AND (pi.variant_id = ci.variant_id OR pi.variant_id IS NULL)
    ORDER BY (pi.variant_id IS NULL)
    LIMIT 1
  ) pi ON TRUE
  WHERE c.user_id = $1
  ORDER BY ci.created_at, ci.id
`;
const getCart = async (userId) => {
  const { rows } = await pool.query(CART_ITEMS_SQL, [userId]);
  let subtotalCents = 0;
  let totalQuantity = 0;
  const items = rows.map((row) => {
    const unitCents = toCents(row.unit_price);
    const lineCents = unitCents * row.quantity;
    // An item is purchasable only if product+variant are active and in stock
    const available =
      row.product_active &&
      (row.variant_id === null || row.variant_active) &&
      row.stock >= row.quantity;
    // Unavailable items are excluded from the subtotal
    if (available) subtotalCents += lineCents;
    totalQuantity += row.quantity;
    return {
      id: row.id,
      productId: row.product_id,
      variantId: row.variant_id,
      title: row.title,
      slug: row.slug,
      variantName: row.variant_name,
      sku: row.sku,
      imageUrl: row.image_url,
      unitPrice: unitCents / 100,
      quantity: row.quantity,
      lineTotal: lineCents / 100,
      stock: row.stock,
      available,
    };
  });
  return {
    items,
    totalQuantity,
    subtotal: subtotalCents / 100,
    hasUnavailableItems: items.some((item) => !item.available),
  };
};
// Get-or-create the user's cart row; the upsert also bumps updated_at
const lockCart = async (client, userId) => {
  const { rows } = await client.query(
    `INSERT INTO carts (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
     RETURNING id`,
    [userId]
  );
  return rows[0].id;
};
// Validates that a product/variant combo can be purchased and returns its stock
const resolvePurchasable = async (client, productId, variantId) => {
  const { rows } = await client.query(
    `SELECT has_variants, is_active, stock_quantity
     FROM products WHERE id = $1`,
    [productId]
  );
  const product = rows[0];
  if (!product || !product.is_active) {
    throw ApiError.notFound("Product not found");
  }
  // Variant-required products must specify one; simple products must not
  if (product.has_variants) {
    if (!variantId) {
      throw ApiError.badRequest("Variant is required for this product");
    }
    const { rows: variants } = await client.query(
      `SELECT stock_quantity, is_active
       FROM product_variants
       WHERE id = $1 AND product_id = $2`,
      [variantId, productId]
    );
    if (!variants[0] || !variants[0].is_active) {
      throw ApiError.notFound("Variant not found");
    }
    return { stock: variants[0].stock_quantity };
  }
  if (variantId) throw ApiError.badRequest("This product has no variants");
  return { stock: product.stock_quantity };
};
// Enforces the per-line quantity cap and available stock
const assertQuantityAllowed = (quantity, stock) => {
  if (quantity > MAX_LINE_QUANTITY) {
    throw ApiError.badRequest(
      `Quantity cannot exceed ${MAX_LINE_QUANTITY} per item`
    );
  }
  if (quantity > stock) {
    throw ApiError.conflict("Requested quantity exceeds available stock", {
      available: stock,
    });
  }
};
const addItem = async (userId, { productId, variantId, quantity = 1 }) => {
  const variant = variantId ?? null;
  await withTransaction(async (client) => {
    const cartId = await lockCart(client, userId);
    const { stock } = await resolvePurchasable(client, productId, variant);
    // IS NOT DISTINCT FROM treats NULL variant ids as equal for matching
    const { rows } = await client.query(
      `SELECT id, quantity
       FROM cart_items
       WHERE cart_id = $1
         AND product_id = $2
         AND variant_id IS NOT DISTINCT FROM $3::uuid`,
      [cartId, productId, variant]
    );
    const newQuantity = (rows[0]?.quantity ?? 0) + quantity;
    assertQuantityAllowed(newQuantity, stock);
    if (rows[0]) {
      await client.query(`UPDATE cart_items SET quantity = $1 WHERE id = $2`, [
        newQuantity,
        rows[0].id,
      ]);
    } else {
      await client.query(
        `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity)
         VALUES ($1, $2, $3, $4)`,
        [cartId, productId, variant, newQuantity]
      );
    }
  });
  return getCart(userId);
};
const updateItem = async (userId, itemId, quantity) => {
  await withTransaction(async (client) => {
    const cartId = await lockCart(client, userId);
    const { rows } = await client.query(
      `SELECT id, product_id, variant_id
       FROM cart_items
       WHERE id = $1 AND cart_id = $2`,
      [itemId, cartId]
    );
    const item = rows[0];
    if (!item) throw ApiError.notFound("Cart item not found");
    const { stock } = await resolvePurchasable(
      client,
      item.product_id,
      item.variant_id
    );
    assertQuantityAllowed(quantity, stock);
    await client.query(`UPDATE cart_items SET quantity = $1 WHERE id = $2`, [
      quantity,
      item.id,
    ]);
  });
  return getCart(userId);
};
const removeItem = async (userId, itemId) => {
  // The join through carts enforces ownership in a single statement
  const { rowCount } = await pool.query(
    `DELETE FROM cart_items ci
     USING carts c
     WHERE ci.id = $1 AND ci.cart_id = c.id AND c.user_id = $2`,
    [itemId, userId]
  );
  if (rowCount === 0) throw ApiError.notFound("Cart item not found");
  await touchCart(pool, userId);
  return getCart(userId);
};
const touchCart = (db, userId) =>
  db.query(
    `UPDATE carts SET updated_at = CURRENT_TIMESTAMP WHERE user_id = $1`,
    [userId]
  );
const clearCartWithClient = async (client, userId) => {
  await client.query(
    `DELETE FROM cart_items
     WHERE cart_id = (SELECT id FROM carts WHERE user_id = $1)`,
    [userId]
  );
  await touchCart(client, userId);
};
const clearCart = async (userId) => {
  await clearCartWithClient(pool, userId);
  return getCart(userId);
};
module.exports = {
  getCart,
  addItem,
  updateItem,
  removeItem,
  clearCart,
  clearCartWithClient,
};