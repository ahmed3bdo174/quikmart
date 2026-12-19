// Category business logic: flat/tree listings, slug lookup with children,
// and create/update/delete with hierarchy integrity checks.
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const slugify = require("../../utils/slugify");
// OWASP: Escape LIKE wildcards AND strip dangerous characters
const escapeLike = (text) => {
  const sanitized = text
    .replace(/[<>"';&|$`\\]/g, "")
    .replace(/[%_]/g, "\\$&");
  return sanitized;
};
const normalizeQuery = (value) => value.toLowerCase();
// Includes a live count of active products per category
const COLUMNS = `
  c.id, c.name, c.slug, c.description, c.parent_id, c.is_active, c.created_at,
  (SELECT COUNT(*) FROM products p
    WHERE p.category_id = c.id AND p.is_active)::int AS product_count
`;
// Maps camelCase API fields to snake_case DB columns for dynamic UPDATEs
const FIELD_COLUMNS = {
  name: "name",
  slug: "slug",
  description: "description",
  parentId: "parent_id",
  isActive: "is_active",
};
// Serializes a DB row into the camelCase API shape
const toCategory = (row) => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  description: row.description,
  parentId: row.parent_id,
  isActive: row.is_active,
  productCount: row.product_count,
  createdAt: row.created_at,
});
// Assembles a flat list into a nested parent/children tree; orphans (parent
// not in the set) are dropped rather than attached anywhere
const buildTree = (categories) => {
  const nodes = new Map(
    categories.map((category) => [category.id, { ...category, children: [] }])
  );
  const roots = [];
  for (const node of nodes.values()) {
    if (node.parentId === null) {
      roots.push(node);
    } else if (nodes.has(node.parentId)) {
      nodes.get(node.parentId).children.push(node);
    }
  }
  return roots;
};
// Hides categories whose ancestor chain is broken (missing parent or cycle),
// which can happen after partial deletes
const filterVisible = (categories) => {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const isVisible = (category) => {
    const seen = new Set();
    let current = category;
    while (current.parentId !== null) {
      if (seen.has(current.id)) return false;
      seen.add(current.id);
      current = byId.get(current.parentId);
      if (!current) return false;
    }
    return true;
  };
  return categories.filter(isVisible);
};
const list = async ({ includeInactive = false, tree = false, q } = {}) => {
  const conditions = [];
  if (!includeInactive) conditions.push("c.is_active");
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}
     FROM categories c
     ${where}
     ORDER BY c.name`
  );
  let categories = filterVisible(rows.map(toCategory));
  if (q) {
    const needle = normalizeQuery(q);
    categories = categories.filter((category) =>
      [category.name, category.slug, category.description]
        .filter(Boolean)
        .some((value) => normalizeQuery(value).includes(needle))
    );
  }
  return tree ? buildTree(categories) : categories;
};
// getById accepts an optional client so it can run inside transactions
const getById = async (id, db = pool) => {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM categories c WHERE c.id = $1`,
    [id]
  );
  if (!rows[0]) throw ApiError.notFound("Category not found");
  return toCategory(rows[0]);
};
const getBySlug = async (slug, includeInactive = false) => {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}
     FROM categories c
     WHERE c.slug = $1 AND ($2::boolean OR c.is_active)`,
    [slug, includeInactive]
  );
  if (!rows[0]) throw ApiError.notFound("Category not found");
  const { rows: children } = await pool.query(
    `SELECT ${COLUMNS}
     FROM categories c
     WHERE c.parent_id = $1 AND ($2::boolean OR c.is_active)
     ORDER BY c.name`,
    [rows[0].id, includeInactive]
  );
  return { ...toCategory(rows[0]), children: children.map(toCategory) };
};
// Verifies the parent exists before assigning it
const assertParentExists = async (db, parentId) => {
  const { rowCount } = await db.query(
    `SELECT 1 FROM categories WHERE id = $1`,
    [parentId]
  );
  if (rowCount === 0) throw ApiError.badRequest("Parent category not found");
};
// Recursive CTE: rejects moves that would create a cycle in the hierarchy
const assertNotDescendant = async (db, categoryId, newParentId) => {
  const { rowCount } = await db.query(
    `WITH RECURSIVE descendants AS (
       SELECT id FROM categories WHERE parent_id = $1
       UNION
       SELECT c.id FROM categories c JOIN descendants d ON c.parent_id = d.id
     )
     SELECT 1 FROM descendants WHERE id = $2`,
    [categoryId, newParentId]
  );
  if (rowCount > 0) {
    throw ApiError.badRequest(
      "A category cannot be moved under one of its own subcategories"
    );
  }
};
const create = async (data) => {
  // Falls back to a slug generated from the name when none is provided
  const slug = data.slug ?? slugify(data.name);
  if (!slug) throw ApiError.badRequest("Slug is required for this name");
  if (data.parentId) await assertParentExists(pool, data.parentId);
  try {
    const { rows } = await pool.query(
      `INSERT INTO categories (name, slug, description, parent_id, is_active)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        data.name,
        slug,
        data.description ?? null,
        data.parentId ?? null,
        data.isActive ?? true,
      ]
    );
    return getById(rows[0].id);
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict("Slug is already in use");
    throw err;
  }
};
const update = async (id, data) => {
  try {
    return await withTransaction(async (client) => {
      // Row lock serializes concurrent edits to the same category
      const { rows: current } = await client.query(
        `SELECT id FROM categories WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (!current[0]) throw ApiError.notFound("Category not found");
      if (data.parentId) {
        if (data.parentId === id) {
          throw ApiError.badRequest("A category cannot be its own parent");
        }
        await assertParentExists(client, data.parentId);
        await assertNotDescendant(client, id, data.parentId);
      }
      const sets = [];
      const values = [];
      for (const [key, column] of Object.entries(FIELD_COLUMNS)) {
        if (data[key] !== undefined) {
          values.push(data[key]);
          sets.push(`${column} = $${values.length}`);
        }
      }
      values.push(id);
      await client.query(
        `UPDATE categories SET ${sets.join(", ")} WHERE id = $${values.length}`,
        values
      );
      return getById(id, client);
    });
  } catch (err) {
    if (err.code === "23505") throw ApiError.conflict("Slug is already in use");
    throw err;
  }
};
const remove = async (id) => {
  await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id FROM categories WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!rows[0]) throw ApiError.notFound("Category not found");
    // Block deletion while children or products still reference the category
    const { rows: counts } = await client.query(
      `SELECT
         (SELECT COUNT(*) FROM categories WHERE parent_id = $1)::int AS children,
         (SELECT COUNT(*) FROM products WHERE category_id = $1)::int AS products`,
      [id]
    );
    if (counts[0].children > 0) {
      throw ApiError.conflict("Category has subcategories. Move or delete them first");
    }
    if (counts[0].products > 0) {
      throw ApiError.conflict("Category has products. Move or delete them first");
    }
    await client.query(`DELETE FROM categories WHERE id = $1`, [id]);
  });
};
module.exports = { list, getById, getBySlug, create, update, remove };