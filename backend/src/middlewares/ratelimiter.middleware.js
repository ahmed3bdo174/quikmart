// Rate limiters built on express-rate-limit. Three tiers: a generous global
// API limit, a strict one for auth endpoints (brute-force protection), and a
// medium one for sensitive writes like order creation.
const rateLimit = require("express-rate-limit");
const ApiError = require("../utils/ApiError");
const createLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => next(ApiError.tooManyRequests(message)),
  });
const apiLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: "Too many requests, please try again later",
});
const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many attempts, please try again in 15 minutes",
});
const strictLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: "Too many requests, please slow down",
});
// OWASP A04:2021 - Rate limit search endpoints specifically to prevent abuse
const searchLimiter = createLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 searches per minute per IP
  message: "Too many search requests, please try again later",
});
module.exports = {
  createLimiter,
  apiLimiter,
  authLimiter,
  strictLimiter,
  searchLimiter,
};