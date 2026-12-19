// Requires req.user.role === "admin" AND a whitelisted source IP, so admin
// powers only work from authorized devices even if an admin credential leaks.
// Must run after authenticate; routers also chain adminIpWhitelist up front.
const ApiError = require("../utils/ApiError");
const { isAdminIpAllowed } = require("./ipWhiteList.middleware");
const requireAdmin = (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized("Authentication required"));
  if (req.user.role !== "admin") {
    return next(ApiError.forbidden("Admin access required"));
  }
  if (!isAdminIpAllowed(req.ip)) {
    console.warn(`[admin] blocked admin role from non-whitelisted IP: ${req.ip}`);
    return next(
      ApiError.forbidden("Admin access is restricted to authorized networks")
    );
  }
  next();
};
module.exports = { requireAdmin };
