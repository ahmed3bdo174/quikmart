// Fine-grained admin authorization: checks admin_permissions joined to the
// permissions table for any of the given permission codes.
const { pool } = require("../config/db");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
// ANY-match: the user needs at least one of the listed permission codes
const hasPermission = async (userId, ...codes) => {
  const { rowCount } = await pool.query(
    `SELECT 1
     FROM admin_permissions ap
     JOIN permissions p ON p.id = ap.permission_id
     WHERE ap.user_id = $1
       AND p.code = ANY($2::text[])
     LIMIT 1`,
    [userId, codes]
  );
  return rowCount > 0;
};
const requirePermission = (...codes) => {
  if (codes.length === 0) {
    throw new Error("requirePermission needs at least one permission code");
  }
  return asyncHandler(async (req, res, next) => {
    if (!req.user) throw ApiError.unauthorized("Authentication required");
    if (!(await hasPermission(req.user.id, ...codes))) {
      throw ApiError.forbidden(
        "You do not have permission to perform this action"
      );
    }
    next();
  });
};
module.exports = { requirePermission, hasPermission };