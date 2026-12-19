// IP allowlist guard factory. Admin routes always require an explicit source
// IP; payment webhooks are permissive only when their dev whitelist is empty.
const env = require("../config/env");
const ApiError = require("../utils/ApiError");
// Strip the IPv4-mapped IPv6 prefix so "::ffff:1.2.3.4" matches "1.2.3.4"
const normalizeIp = (ip = "") =>
  ip.startsWith("::ffff:") ? ip.slice(7) : ip;
const adminAllowedIps = new Set(
  env.security.adminWhitelistIps.map(normalizeIp)
);
const paymentWebhookAllowedIps = new Set(
  env.security.paymentWebhookIps.map(normalizeIp)
);
const ipAllowed = (allowed, ip, allowEmpty) => {
  if (allowed.size === 0) return allowEmpty;
  return allowed.has(normalizeIp(ip));
};
const createIpGuard = (allowed, label, allowEmpty) => (req, res, next) => {
  if (!ipAllowed(allowed, req.ip, allowEmpty)) {
    if (allowed.size === 0) {
      console.warn(`[${label}] blocked: whitelist is empty`);
    } else {
      console.warn(`[${label}] blocked IP: ${normalizeIp(req.ip)}`);
    }
    return next(ApiError.forbidden("Access denied"));
  }
  next();
};
const adminIpWhitelist = createIpGuard(adminAllowedIps, "admin-ip", false);
const paymentWebhookIpGuard = createIpGuard(
  paymentWebhookAllowedIps,
  "payment-webhook-ip",
  !env.isProduction
);
// Boolean variant for checks inside other middleware (e.g. requireAdmin)
const isAdminIpAllowed = (ip) => ipAllowed(adminAllowedIps, ip, false);
module.exports = {
  adminIpWhitelist,
  paymentWebhookIpGuard,
  isAdminIpAllowed,
};