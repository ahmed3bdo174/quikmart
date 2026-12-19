// Product business logic: catalog listing with filters/sorts, product detail,
// CRUD, variants, and image management (files on disk + rows in DB).
const fs = require("fs");
const path = require("path");
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const slugify = require("../../utils/slugify");
const { UPLOAD_DIR } = require("../../middlewares/upload.middleware");
// Public URL prefix images are served under (matches the /uploads static mount)
const PUBLIC_IMAGE_PATH = "/uploads/products";
// Hard cap on images per product to bound storage and query size
const MAX_IMAGES_PER_PRODUCT = 20;
// camelCase API field -> snake_case DB column maps for dynamic UPDATEs
const PRODUCT_COLUMNS = {
  categoryId: "category_id",
  title: "title",
  slug: "slug",
  sku: "sku",
  description: "description",
  price: "price",
  stockQuantity: "stock_quantity",
  attributes: "attributes",
  isActive: "is_active",
};
const VARIANT_COLUMNS = {
  sku: "sku",
  variantName: "variant_name",
  price: "price",
  stockQuantity: "stock_quantity",
  attributes: "attributes",
  isActive: "is_active",
};
// Whitelisted ORDER BY expressions keyed by the client's sort parameter
const SORTS = {
  newest: "created_at DESC, id",
  price_asc: "min_price ASC, id",
  price_desc: "min_price DESC, id",
  rating: "avg_rating DESC, review_count DESC, id",
};
const escapeLike = (text) => {
  // OWASP: Escape LIKE wildcards AND strip dangerous characters
  // This prevents SQL injection via LIKE patterns and XSS via special chars
  const sanitized = text
    .replace(/[<>"';&|$`\\]/g, "") // Remove dangerous characters
    .replace(/[%_]/g, "\\$&"); // Escape LIKE wildcards
  return sanitized;
};
// Builds dynamic SET clauses; attributes is JSON.stringify'd and cast to jsonb
const buildSets = (data, columns) => {
  const sets = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (data[key] === undefined) continue;
    if (key === "attributes") {
      values.push(JSON.stringify(data[key]));
      sets.push(`${column} = $${values.length}::jsonb`);
    } else {
      values.push(data[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  return { sets, values };
};
// Best-effort file cleanup; missing files are ignored
const deleteFiles = async (filePaths) => {
  await Promise.all(
    filePaths.map((filePath) => fs.promises.unlink(filePath).catch(() => {}))
  );
};
// Serializes a variant row; falls back to the product price when the variant
// has no override
const toVariant = (row, productPrice) => ({
  id: row.id,
  sku: row.sku,
  variantName: row.variant_name,
  price: row.price === null ? Number(productPrice) : Number(row.price),
  stockQuantity: row.stock_quantity,
  attributes: row.attributes,
  isActive: row.is_active,
});
// Serializes an image row to the API shape
const toImage = (row) => ({
  id: row.id,
  variantId: row.variant_id,
  url: row.image_url,
  isPrimary: row.is_primary,
  sortOrder: row.sort_order,
});
// Catalog listing: two-level query — inner filters on product/category,
// outer applies price/stock filters on the aggregated min/max price and
// stock computed across variants.
const list = async (query, { includeInactive = false } = {}) => {
  const { page, limit, q, category, minPrice, maxPrice, inStock, sort } = query;
  const values = [];
  const inner = [];
  const outer = [];
  if (!includeInactive) inner.push("p.is_active = TRUE", "c.is_active = TRUE");
  if (q) {
    values.push(`%${escapeLike(q)}%`);
    const searchParam = `$${values.length}`;
    const categoryActiveCondition = includeInactive ? "" : "AND category.is_active";
    const childActiveCondition = includeInactive ? "" : "AND child.is_active";
    inner.push(`(
      p.title ILIKE ${searchParam}
      OR COALESCE(p.description, '') ILIKE ${searchParam}
      OR COALESCE(p.sku, '') ILIKE ${searchParam}
      OR p.category_id IN (
        WITH RECURSIVE matching_categories AS (
          SELECT category.id
          FROM categories category
          WHERE (category.name ILIKE ${searchParam}
            OR category.slug ILIKE ${searchParam}
            OR COALESCE(category.description, '') ILIKE ${searchParam})
            ${categoryActiveCondition}
          UNION
          SELECT child.id
          FROM categories child
          JOIN matching_categories parent ON child.parent_id = parent.id
          WHERE TRUE ${childActiveCondition}
        )
        SELECT id FROM matching_categories
      )
      OR EXISTS (
        SELECT 1 FROM product_variants v
        WHERE v.product_id = p.id
          AND v.is_active
          AND (v.variant_name ILIKE ${searchParam} OR v.sku ILIKE ${searchParam})
      )
    )`);
  }
  if (category) {
    values.push(category);
    // Recursive CTE includes products in the category's whole subtree
    inner.push(`p.category_id IN (
      WITH RECURSIVE tree AS (
        SELECT id FROM categories WHERE slug = $${values.length}
        UNION
        SELECT c2.id FROM categories c2 JOIN tree t ON c2.parent_id = t.id
      ) SELECT id FROM tree)`);
  }
  if (minPrice !== undefined) {
    values.push(minPrice);
    outer.push(`max_price >= $${values.length}`);
  }
  if (maxPrice !== undefined) {
    values.push(maxPrice);
    outer.push(`min_price <= $${values.length}`);
  }
  if (inStock) outer.push("stock > 0");
  const innerSql = inner.length ? `WHERE ${inner.join(" AND ")}` : "";
  const outerSql = outer.length ? `WHERE ${outer.join(" AND ")}` : "";
  values.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT *, COUNT(*) OVER()::int AS total
     FROM (
       SELECT p.id, p.title, p.slug, p.has_variants, p.is_active, p.created_at,
              c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
              COALESCE(vs.min_price, p.price) AS min_price,
              COALESCE(vs.max_price, p.price) AS max_price,
              COALESCE(vs.stock, p.stock_quantity)::int AS stock,
              pi.image_url,
              COALESCE(r.avg_rating, 0) AS avg_rating,
              COALESCE(r.review_count, 0) AS review_count
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN LATERAL (
         SELECT MIN(COALESCE(v.price, p.price)) AS min_price,
                MAX(COALESCE(v.price, p.price)) AS max_price,
                SUM(v.stock_quantity) AS stock
         FROM product_variants v
         WHERE v.product_id = p.id AND v.is_active
       ) vs ON p.has_variants = TRUE
       LEFT JOIN LATERAL (
         SELECT ROUND(AVG(rating), 2) AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews WHERE product_id = p.id
       ) r ON TRUE
       LEFT JOIN LATERAL (
         SELECT image_url
         FROM product_images pi
         WHERE pi.product_id = p.id AND pi.is_primary
         ORDER BY (pi.variant_id IS NULL) DESC
         LIMIT 1
       ) pi ON TRUE
       ${innerSql}
     ) t
     ${outerSql}
     ORDER BY ${SORTS[sort]}
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return {
    products: rows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      imageUrl: row.image_url,
      minPrice: Number(row.min_price),
      maxPrice: Number(row.max_price),
      hasVariants: row.has_variants,
      inStock: row.stock > 0,
      isActive: row.is_active,
      category: {
        id: row.category_id,
        name: row.category_name,
        slug: row.category_slug,
      },
      rating: { average: Number(row.avg_rating), count: row.review_count },
    })),
    pagination: { page, limit, total: rows[0]?.total ?? 0 },
  };
};
// Product detail by id or slug, including variants, images and rating.
// Inactive products/categories are hidden unless includeInactive is set.
const getDetail = async ({ id, slug }, { includeInactive = false } = {}) => {
  const { rows } = await pool.query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug,
            c.is_active AS category_active
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE ${id ? "p.id = $1" : "p.slug = $1"}`,
    [id ?? slug]
  );
  const product = rows[0];
  if (
    !product ||
    (!includeInactive && (!product.is_active || !product.category_active))
  ) {
    throw ApiError.notFound("Product not found");
  }
  const { rows: variants } = await pool.query(
    `SELECT id, sku, variant_name, price, stock_quantity, attributes, is_active
     FROM product_variants
     WHERE product_id = $1 AND ($2::boolean OR is_active)
     ORDER BY created_at, id`,
    [product.id, includeInactive]
  );
  const { rows: images } = await pool.query(
    `SELECT id, variant_id, image_url, is_primary, sort_order
     FROM product_images
     WHERE product_id = $1
     ORDER BY sort_order, created_at`,
    [product.id]
  );
  const { rows: rating } = await pool.query(
    `SELECT COALESCE(ROUND(AVG(rating), 2), 0) AS average, COUNT(*)::int AS count
     FROM reviews WHERE product_id = $1`,
    [product.id]
  );
  return {
    id: product.id,
    title: product.title,
    slug: product.slug,
    sku: product.sku,
    description: product.description,
    price: Number(product.price),
    stockQuantity: product.stock_quantity,
    hasVariants: product.has_variants,
    attributes: product.attributes,
    isActive: product.is_active,
    createdAt: product.created_at,
    updatedAt: product.updated_at,
    category: {
      id: product.category_id,
      name: product.category_name,
      slug: product.category_slug,
    },
    variants: variants.map((row) => toVariant(row, product.price)),
    images: images.map(toImage),
    rating: { average: Number(rating[0].average), count: rating[0].count },
  };
};
// Inserts one variant row; price falls back to NULL so the product price applies
const insertVariant = (client, productId, variant) =>
  client.query(
    `INSERT INTO product_variants
       (product_id, sku, variant_name, price, stock_quantity, attributes, is_active)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      productId,
      variant.sku,
      variant.variantName,
      variant.price ?? null,
      variant.stockQuantity ?? 0,
      JSON.stringify(variant.attributes ?? {}),
      variant.isActive ?? true,
    ]
  );
// SELECT ... FOR UPDATE on the product serializes variant/image mutations
const lockProduct = async (client, productId) => {
  const { rows } = await client.query(
    `SELECT id, sku, has_variants FROM products WHERE id = $1 FOR UPDATE`,
    [productId]
  );
  if (!rows[0]) throw ApiError.notFound("Product not found");
  return rows[0];
};
// Translates Postgres unique-violation (23505) into a friendly conflict error
const rethrowUnique = (err, message) => {
  if (err.code === "23505") throw ApiError.conflict(message);
  throw err;
};
const create = async (data) => {
  const variants = data.variants ?? [];
  // Presence of variants switches the product into variant-managed stock mode
  const hasVariants = variants.length > 0;
  const slug = data.slug ?? slugify(data.title);
  if (!slug) throw ApiError.badRequest("Slug is required for this title");
  try {
    const productId = await withTransaction(async (client) => {
      const { rowCount } = await client.query(
        `SELECT 1 FROM categories WHERE id = $1`,
        [data.categoryId]
      );
      if (rowCount === 0) throw ApiError.badRequest("Category not found");
      // Variant products keep stock_quantity at 0; stock lives on variants
      const { rows } = await client.query(
        `INSERT INTO products
           (category_id, title, slug, sku, description, price, stock_quantity,
            has_variants, attributes, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
         RETURNING id`,
        [
          data.categoryId,
          data.title,
          slug,
          data.sku ?? null,
          data.description ?? null,
          data.price,
          hasVariants ? 0 : data.stockQuantity ?? 0,
          hasVariants,
          JSON.stringify(data.attributes ?? {}),
          data.isActive ?? true,
        ]
      );
      for (const variant of variants) {
        await insertVariant(client, rows[0].id, variant);
      }
      return rows[0].id;
    });
    return getDetail({ id: productId }, { includeInactive: true });
  } catch (err) {
    return rethrowUnique(err, "Slug, SKU or variant name already exists");
  }
};
const update = async (productId, data) => {
  try {
    await withTransaction(async (client) => {
      const product = await lockProduct(client, productId);
      if (data.categoryId) {
        const { rowCount } = await client.query(
          `SELECT 1 FROM categories WHERE id = $1`,
          [data.categoryId]
        );
        if (rowCount === 0) throw ApiError.badRequest("Category not found");
      }
      // For variant products, stock is managed per-variant, not on the product
      if (product.has_variants && data.stockQuantity > 0) {
        throw ApiError.badRequest("Stock is managed per variant for this product");
      }
      const { sets, values } = buildSets(data, PRODUCT_COLUMNS);
      values.push(productId);
      await client.query(
        `UPDATE products
         SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP
         WHERE id = $${values.length}`,
        values
      );
    });
    return getDetail({ id: productId }, { includeInactive: true });
  } catch (err) {
    return rethrowUnique(err, "Slug or SKU already exists");
  }
};
const remove = async (productId) => {
  // Collect image paths first so files can be deleted after the DB row goes
  const { rows: images } = await pool.query(
    `SELECT image_url FROM product_images WHERE product_id = $1`,
    [productId]
  );
  try {
    const { rowCount } = await pool.query(`DELETE FROM products WHERE id = $1`, [
      productId,
    ]);
    if (rowCount === 0) throw ApiError.notFound("Product not found");
  } catch (err) {
    // 23503 = order_items reference this product; it must be deactivated instead
    if (err.code === "23503") {
      throw ApiError.conflict(
        "This product has orders and cannot be deleted. Deactivate it instead"
      );
    }
    throw err;
  }
  await deleteFiles(
    images.map((row) => path.join(UPLOAD_DIR, path.basename(row.image_url)))
  );
};
const addVariant = async (productId, data) => {
  try {
    await withTransaction(async (client) => {
      const product = await lockProduct(client, productId);
      await insertVariant(client, productId, data);
      // First variant flips the product into has_variants mode
      if (!product.has_variants) {
        await client.query(
          `UPDATE products
           SET has_variants = TRUE, stock_quantity = 0,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [productId]
        );
      }
    });
    return getDetail({ id: productId }, { includeInactive: true });
  } catch (err) {
    return rethrowUnique(err, "Variant SKU or name already exists");
  }
};
const updateVariant = async (productId, variantId, data) => {
  const { sets, values } = buildSets(data, VARIANT_COLUMNS);
  values.push(variantId, productId);
  try {
    const { rowCount } = await pool.query(
      `UPDATE product_variants
       SET ${sets.join(", ")}
       WHERE id = $${values.length - 1} AND product_id = $${values.length}`,
      values
    );
    if (rowCount === 0) throw ApiError.notFound("Variant not found");
  } catch (err) {
    return rethrowUnique(err, "Variant SKU or name already exists");
  }
  return getDetail({ id: productId }, { includeInactive: true });
};
const removeVariant = async (productId, variantId) => {
  await withTransaction(async (client) => {
    const product = await lockProduct(client, productId);
    const { rows: count } = await client.query(
      `SELECT COUNT(*)::int AS total FROM product_variants WHERE product_id = $1`,
      [productId]
    );
    // Removing the last variant requires the product to have its own SKU,
    // otherwise the product becomes unpurchasable
    const isLast = count[0].total === 1;
    if (isLast && !product.sku) {
      throw ApiError.badRequest(
        "Set a SKU on the product before deleting its last variant"
      );
    }
    try {
      const { rowCount } = await client.query(
        `DELETE FROM product_variants WHERE id = $1 AND product_id = $2`,
        [variantId, productId]
      );
      if (rowCount === 0) throw ApiError.notFound("Variant not found");
    } catch (err) {
      // 23503 = order_items reference this variant
      if (err.code === "23503") {
        throw ApiError.conflict(
          "This variant has orders and cannot be deleted. Deactivate it instead"
        );
      }
      throw err;
    }
    // Last variant removed: product reverts to simple (non-variant) mode
    if (isLast) {
      await client.query(
        `UPDATE products SET has_variants = FALSE, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [productId]
      );
    }
  });
  return getDetail({ id: productId }, { includeInactive: true });
};
// Registers already-uploaded image files as product_images rows. The first
// image in each variant scope becomes primary automatically.
const addImages = async (productId, files, variantId) => {
  return withTransaction(async (client) => {
    await lockProduct(client, productId);
    if (variantId) {
      const { rowCount } = await client.query(
        `SELECT 1 FROM product_variants WHERE id = $1 AND product_id = $2`,
        [variantId, productId]
      );
      if (rowCount === 0) {
        throw ApiError.badRequest("Variant not found for this product");
      }
    }
    const { rows: total } = await client.query(
      `SELECT COUNT(*)::int AS total FROM product_images WHERE product_id = $1`,
      [productId]
    );
    if (total[0].total + files.length > MAX_IMAGES_PER_PRODUCT) {
      throw ApiError.badRequest(
        `A product can have up to ${MAX_IMAGES_PER_PRODUCT} images`
      );
    }
    // Primary flag is scoped per variant (or per product when variantId is null)
    const { rows: stats } = await client.query(
      `SELECT COUNT(*) FILTER (WHERE is_primary)::int AS primaries,
              COALESCE(MAX(sort_order), -1) AS max_sort
       FROM product_images
       WHERE product_id = $1 AND variant_id IS NOT DISTINCT FROM $2::uuid`,
      [productId, variantId ?? null]
    );
    let hasPrimary = stats[0].primaries > 0;
    let sortOrder = Number(stats[0].max_sort) + 1;
    const created = [];
    for (const file of files) {
      const { rows } = await client.query(
        `INSERT INTO product_images
           (product_id, variant_id, image_url, is_primary, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, variant_id, image_url, is_primary, sort_order`,
        [
          productId,
          variantId ?? null,
          `${PUBLIC_IMAGE_PATH}/${file.filename}`,
          !hasPrimary,
          sortOrder++,
        ]
      );
      hasPrimary = true;
      created.push(toImage(rows[0]));
    }
    return created;
  });
};
// Moves the primary flag to another image within the same variant scope
const setPrimaryImage = async (productId, imageId) => {
  await withTransaction(async (client) => {
    await lockProduct(client, productId);
    const { rows } = await client.query(
      `SELECT id, variant_id FROM product_images
       WHERE id = $1 AND product_id = $2`,
      [imageId, productId]
    );
    if (!rows[0]) throw ApiError.notFound("Image not found");
    await client.query(
      `UPDATE product_images SET is_primary = FALSE
       WHERE product_id = $1
         AND variant_id IS NOT DISTINCT FROM $2::uuid
         AND is_primary`,
      [productId, rows[0].variant_id]
    );
    await client.query(
      `UPDATE product_images SET is_primary = TRUE WHERE id = $1`,
      [imageId]
    );
  });
  return getDetail({ id: productId }, { includeInactive: true });
};
// Deletes an image row and its file; promotes the next image if it was primary
const removeImage = async (productId, imageId) => {
  const imageUrl = await withTransaction(async (client) => {
    await lockProduct(client, productId);
    const { rows } = await client.query(
      `DELETE FROM product_images
       WHERE id = $1 AND product_id = $2
       RETURNING variant_id, image_url, is_primary`,
      [imageId, productId]
    );
    if (!rows[0]) throw ApiError.notFound("Image not found");
    if (rows[0].is_primary) {
      await client.query(
        `UPDATE product_images SET is_primary = TRUE
         WHERE id = (
           SELECT id FROM product_images
           WHERE product_id = $1 AND variant_id IS NOT DISTINCT FROM $2::uuid
           ORDER BY sort_order, created_at
           LIMIT 1
         )`,
        [productId, rows[0].variant_id]
      );
    }
    return rows[0].image_url;
  });
  await deleteFiles([path.join(UPLOAD_DIR, path.basename(imageUrl))]);
  return getDetail({ id: productId }, { includeInactive: true });
};
module.exports = {
  list,
  getDetail,
  create,
  update,
  remove,
  addVariant,
  updateVariant,
  removeVariant,
  addImages,
  setPrimaryImage,
  removeImage,
  deleteFiles,
};