// Auth cookie helpers. Cookie maxAge is derived from JWT_EXPIRES_IN so the
// browser cookie and the token expire at the same time.
const env = require("../config/env");
// Multipliers for converting JWT_EXPIRES_IN units ("7d", "12h", ...) to ms
const UNIT_MS = {
  ms: 1,
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
};
const parseDurationMs = (value) => {
  const match = /^(\d+)\s*(ms|s|m|h|d|w)?$/i.exec(String(value).trim());
  if (!match) {
    // Bad format surfaces at startup rather than on the first login
    throw new Error(`Unsupported JWT_EXPIRES_IN format: "${value}"`);
  }
  const unit = (match[2] || "ms").toLowerCase();
  return Number(match[1]) * UNIT_MS[unit];
};
const MAX_AGE_MS = parseDurationMs(env.jwt.expiresIn);
// httpOnly keeps the token unreadable by JavaScript (XSS mitigation)
const baseOptions = () => ({
  httpOnly: true,
  secure: env.cookie.secure,
  sameSite: env.cookie.sameSite,
  domain: env.cookie.domain,
  path: "/",
});
const setAuthCookie = (res, token) => {
  res.cookie(env.cookie.name, token, { ...baseOptions(), maxAge: MAX_AGE_MS });
};
const clearAuthCookie = (res) => {
  res.clearCookie(env.cookie.name, baseOptions());
};
module.exports = { setAuthCookie, clearAuthCookie };