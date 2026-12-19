// Admin permission management: listing the catalog, reading an admin's grants,
// and grant/revoke with delegation rules (who may grant, who may revoke).
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
// Shared SELECT joining permissions to the grants of one user, incl. granter info
const toPermission = (row) => ({
  code: row.code,
  description: row.description,
  canGrant: row.can_grant,
  grantedAt: row.granted_at,
  grantedBy: row.granted_by_id
    ? { id: row.granted_by_id, name: row.granted_by_name }
    : null,
});
const PERMISSIONS_SQL = `
  SELECT p.code, p.description, ap.can_grant, ap.granted_at,
         g.id AS granted_by_id, g.full_name AS granted_by_name
  FROM admin_permissions ap
  JOIN permissions p ON p.id = ap.permission_id
  LEFT JOIN users g ON g.id = ap.granted_by
  WHERE ap.user_id = $1
  ORDER BY p.code
`;
const listPermissions = async () => {
  const { rows } = await pool.query(
    `SELECT code, description FROM permissions ORDER BY code`
  );
  return rows;
};
const getMyPermissions = async (userId) => {
  const { rows } = await pool.query(PERMISSIONS_SQL, [userId]);
  return rows.map(toPermission);
};
// Fetches a user row on the given client/pool and 404s when missing
const loadAdminUser = async (db, userId) => {
  const { rows } = await db.query(
    `SELECT id, full_name, email, role, is_active FROM users WHERE id = $1`,
    [userId]
  );
  if (!rows[0]) throw ApiError.notFound("User not found");
  return rows[0];
};
const getAdminPermissions = async (userId) => {
  const user = await loadAdminUser(pool, userId);
  if (user.role !== "admin") {
    throw ApiError.badRequest("This user is not an admin");
  }
  const { rows } = await pool.query(PERMISSIONS_SQL, [userId]);
  return {
    user: { id: user.id, fullName: user.full_name, email: user.email },
    permissions: rows.map(toPermission),
  };
};
const grant = async (actor, userId, { permissionCode, canGrant = false }) => {
  // Self-granting is forbidden to prevent privilege escalation
  if (actor.id === userId) {
    throw ApiError.badRequest("You cannot grant permissions to yourself");
  }
  const target = await loadAdminUser(pool, userId);
  if (target.role !== "admin") {
    throw ApiError.badRequest("Permissions can only be granted to admin users");
  }
  if (!target.is_active) {
    throw ApiError.badRequest("This user is deactivated");
  }
  // LEFT JOIN reveals whether the actor holds this permission and may delegate it
  const { rows: mine } = await pool.query(
    `SELECT p.id, ap.can_grant
     FROM permissions p
     LEFT JOIN admin_permissions ap
            ON ap.permission_id = p.id AND ap.user_id = $1
     WHERE p.code = $2`,
    [actor.id, permissionCode]
  );
  if (!mine[0]) throw ApiError.notFound("Permission not found");
  if (!mine[0].can_grant) {
    throw ApiError.forbidden("You are not allowed to grant this permission");
  }
  try {
    await pool.query(
      `INSERT INTO admin_permissions
         (user_id, permission_id, can_grant, granted_by, granter_can_grant)
       VALUES ($1, $2, $3, $4, TRUE)`,
      [userId, mine[0].id, canGrant, actor.id]
    );
  } catch (err) {
    // 23505 = duplicate grant; 23503 = FK violation (permission/granter missing)
    if (err.code === "23505") {
      throw ApiError.conflict("This user already has this permission");
    }
    if (err.code === "23503") {
      throw ApiError.forbidden("You are not allowed to grant this permission");
    }
    throw err;
  }
  return getAdminPermissions(userId);
};
const revoke = async (actor, userId, permissionCode) => {
  // Self-revocation would lock the actor out of their own admin powers
  if (actor.id === userId) {
    throw ApiError.forbidden("You cannot revoke your own permission");
  }
  return withTransaction(async (client) => {
    const { rows: permissions } = await client.query(
      `SELECT id FROM permissions WHERE code = $1`,
      [permissionCode]
    );
    if (!permissions[0]) throw ApiError.notFound("Permission not found");
    const permissionId = permissions[0].id;
    const { rows: grants } = await client.query(
      `SELECT id, granted_by
       FROM admin_permissions
       WHERE user_id = $1 AND permission_id = $2
       FOR UPDATE`,
      [userId, permissionId]
    );
    if (!grants[0]) {
      throw ApiError.notFound("This user does not have this permission");
    }
    // granted_by NULL means a system-level seed grant that can't be revoked via API
    if (grants[0].granted_by === null) {
      throw ApiError.forbidden(
        "This permission was assigned at system level and cannot be revoked here"
      );
    }
    // Walks the grant chain upward: the actor must be the granter or an ancestor
    const { rowCount: isAncestor } = await client.query(
      `WITH RECURSIVE chain AS (
         SELECT user_id, granted_by
         FROM admin_permissions
         WHERE user_id = $1 AND permission_id = $2
         UNION
         SELECT ap.user_id, ap.granted_by
         FROM admin_permissions ap
         JOIN chain c ON ap.user_id = c.granted_by AND ap.permission_id = $2
       )
       SELECT 1 FROM chain WHERE granted_by = $3 LIMIT 1`,
      [userId, permissionId, actor.id]
    );
    if (isAncestor === 0) {
      throw ApiError.forbidden(
        "Only the admin who granted this permission, or someone above them, can revoke it"
      );
    }
    // Counts permissions downstream of this grant that also become orphaned
    const { rows: downstream } = await client.query(
      `WITH RECURSIVE down AS (
         SELECT user_id
         FROM admin_permissions
         WHERE granted_by = $1 AND permission_id = $2
         UNION
         SELECT ap.user_id
         FROM admin_permissions ap
         JOIN down d ON ap.granted_by = d.user_id AND ap.permission_id = $2
       )
       SELECT COUNT(*)::int AS total FROM down`,
      [userId, permissionId]
    );
    await client.query(`DELETE FROM admin_permissions WHERE id = $1`, [
      grants[0].id,
    ]);
    return { revoked: true, downstreamRevoked: downstream[0].total };
  });
};
// Dashboard analytics: headline totals, revenue per day (last 30 days),
// order counts by status, and top-selling products by revenue.
// Cancelled/refunded orders are excluded from revenue figures.
const getStats = async () => {
  // Headline counters in one round trip
  const { rows: totals } = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM orders
        WHERE status NOT IN ('cancelled', 'refunded')) AS orders,
      (SELECT COALESCE(SUM(total_amount), 0)::float FROM orders
        WHERE status NOT IN ('cancelled', 'refunded')) AS revenue,
      (SELECT COUNT(*)::int FROM orders WHERE status = 'pending') AS pending_orders,
      (SELECT COUNT(*)::int FROM products WHERE is_active = TRUE) AS products,
      (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE) AS users,
      (SELECT COUNT(*)::int FROM product_variants v
        JOIN products p ON p.id = v.product_id
        WHERE v.is_active = TRUE AND p.is_active = TRUE
          AND v.stock_quantity <= 5) AS low_stock
  `);

  // Revenue + order count per day for the last 30 days; generate_series
  // keeps days with no orders as zero rows so the chart has no gaps
  const { rows: salesByDay } = await pool.query(`
    SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
           COALESCE(SUM(o.total_amount), 0)::float AS revenue,
           COUNT(o.id)::int AS orders
    FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') AS d(day)
    LEFT JOIN orders o
      ON o.created_at::date = d.day
     AND o.status NOT IN ('cancelled', 'refunded')
    GROUP BY d.day
    ORDER BY d.day
  `);

  const { rows: ordersByStatus } = await pool.query(`
    SELECT status, COUNT(*)::int AS count
    FROM orders
    GROUP BY status
    ORDER BY count DESC
  `);

  // Top 5 products by revenue across non-cancelled orders
  const { rows: topProducts } = await pool.query(`
    SELECT oi.product_title_snapshot AS title,
           SUM(oi.quantity)::int AS quantity,
           SUM(oi.line_total)::float AS revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status NOT IN ('cancelled', 'refunded')
    GROUP BY oi.product_id, oi.product_title_snapshot
    ORDER BY revenue DESC
    LIMIT 5
  `);

  const t = totals[0];
  return {
    totals: {
      orders: t.orders,
      revenue: t.revenue,
      pendingOrders: t.pending_orders,
      products: t.products,
      users: t.users,
      lowStock: t.low_stock,
    },
    salesByDay,
    ordersByStatus,
    topProducts,
  };
};
module.exports = {
  listPermissions,
  getMyPermissions,
  getAdminPermissions,
  grant,
  revoke,
  getStats,
};