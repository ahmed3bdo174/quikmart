// CSRF guard for cookie-authenticated requests. Since the auth cookie is
// SameSite=Lax this is defense-in-depth: it verifies the Origin/Referer of
// state-changing requests matches an allowed client origin.
const env = require("../config/env");
const ApiError = require("../utils/ApiError");
// Safe methods can't change state, so they never need CSRF checks
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const allowedOrigins = env.clientOrigins;
// Same wildcard matching as the CORS origin check (e.g. https://*.ngrok.io)
const originAllowed = (origin) =>
  allowedOrigins.some((pattern) => {
    if (pattern === origin) return true;
    if (pattern.includes("*")) {
      const regex = new RegExp(
        "^" + pattern.replace(/\./g, "\\.").replace(/\*/g, "[^/]+").replace(/\?/g, ".") + "$"
      );
      return regex.test(origin);
    }
    return false;
  });
const originFromReferer = (referer) => {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
};
const csrfGuard = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  // Only cookie-based auth is CSRF-able; Bearer-token clients are exempt
  const usesCookieAuth =
    Boolean(req.cookies?.[env.cookie.name]) && !req.headers.authorization;
  if (!usesCookieAuth) return next();
  const origin = req.headers.origin || originFromReferer(req.headers.referer);
  if (!origin || !originAllowed(origin)) {
    return next(ApiError.forbidden("Cross-site request blocked"));
  }
  next();
};
module.exports = { csrfGuard };