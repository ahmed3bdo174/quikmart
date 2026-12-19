// Admin user-management service: paginated listing, profile + order stats,
// and role/status updates with admin-permission cleanup on demotion.
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
// Escapes LIKE wildcards so user search input is matched literally
const escapeLike = (text) => text.replace(/[\\%_]/g, "\\$&");
const toUser = (row) => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  phone: row.phone,
  role: row.role,
  isActive: row.is_active,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});
// Build dynamic filters from whichever query params were supplied
const list = async ({ page, limit, search, role, isActive }) => {
  const where = [];
  const values = [];
  if (search) {
    values.push(`%${escapeLike(search)}%`);
    where.push(
      `(full_name ILIKE $${values.length}
        OR email ILIKE $${values.length}
        OR phone ILIKE $${values.length})`
    );
  }
  if (role) {
    values.push(role);
    where.push(`role = $${values.length}`);
  }
  if (isActive !== undefined) {
    values.push(isActive);
    where.push(`is_active = $${values.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  values.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT id, full_name, email, phone, role, is_active, created_at, updated_at,
            COUNT(*) OVER()::int AS total
     FROM users
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return {
    users: rows.map(toUser),
    pagination: { page, limit, total: rows[0]?.total ?? 0 },
  };
};
// Fetches a user plus aggregated order stats; admins also get their granted
// permissions. Accepts an optional client for use inside transactions.
const getById = async (userId, db = pool) => {
  const { rows } = await db.query(
    `SELECT id, full_name, email, phone, role, is_active, created_at, updated_at
     FROM users WHERE id = $1`,
    [userId]
  );
  if (!rows[0]) throw ApiError.notFound("User not found");
  const { rows: stats } = await db.query(
    `SELECT COUNT(*)::int AS orders_count,
            COALESCE(SUM(total_amount)
              FILTER (WHERE status NOT IN ('cancelled', 'returned', 'refunded')),
              0) AS total_spent,
            MAX(created_at) AS last_order_at
     FROM orders WHERE user_id = $1`,
    [userId]
  );
  const user = {
    ...toUser(rows[0]),
    stats: {
      ordersCount: stats[0].orders_count,
      totalSpent: Number(stats[0].total_spent),
      lastOrderAt: stats[0].last_order_at,
    },
  };
  if (user.role === "admin") {
    const { rows: permissions } = await db.query(
      `SELECT p.code, ap.can_grant, ap.granted_at
       FROM admin_permissions ap
       JOIN permissions p ON p.id = ap.permission_id
       WHERE ap.user_id = $1
       ORDER BY p.code`,
      [userId]
    );
    user.permissions = permissions.map((row) => ({
      code: row.code,
      canGrant: row.can_grant,
      grantedAt: row.granted_at,
    }));
  }
  return user;
};
// Updates is_active/role. actorId is the admin performing the change.
const update = async (actorId, userId, { isActive, role }) => {
  // Prevents admins from locking themselves out
  if (actorId === userId) {
    throw ApiError.badRequest("You cannot change your own role or status");
  }
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, role FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    if (!rows[0]) throw ApiError.notFound("User not found");
    // Demoting an admin to customer revokes all of their admin permissions
    if (role === "customer" && rows[0].role === "admin") {
      await client.query(`DELETE FROM admin_permissions WHERE user_id = $1`, [
        userId,
      ]);
    }
    const sets = [];
    const values = [];
    if (isActive !== undefined) {
      values.push(isActive);
      sets.push(`is_active = $${values.length}`);
    }
    if (role !== undefined) {
      values.push(role);
      sets.push(`role = $${values.length}`);
    }
    values.push(userId);
    await client.query(
      `UPDATE users
       SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $${values.length}`,
      values
    );
    return getById(userId, client);
  });
};
module.exports = { list, getById, update };