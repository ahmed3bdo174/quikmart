// JWT authentication: extracts the token from the Authorization header or the
// auth cookie, verifies it, then loads the active user from the database.
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const { pool } = require("../config/db");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Bearer header takes precedence over the cookie for non-browser clients
const extractToken = (req) => {
  const header = req.headers.authorization || "";
  const [scheme, bearer] = header.split(" ");
  if (scheme === "Bearer" && bearer) return bearer;
  const cookieToken = req.cookies?.[env.cookie.name];
  if (cookieToken) return cookieToken;
  return null;
};
// Pins the algorithm to HS256 to prevent algorithm-confusion attacks
const verifyToken = (token) => {
  try {
    return jwt.verify(token, env.jwt.secret, { algorithms: ["HS256"] });
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw ApiError.unauthorized("Token expired");
    }
    throw ApiError.unauthorized("Invalid token");
  }
};
// Fresh DB lookup on every request so deactivated users lose access immediately
const loadUser = async (userId) => {
  const { rows } = await pool.query(
    `SELECT id, full_name, email, role, is_active
     FROM users
     WHERE id = $1`,
    [userId]
  );
  const user = rows[0];
  if (!user || !user.is_active) {
    throw ApiError.unauthorized("Account not found or disabled");
  }
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
  };
};
// Strict variant: rejects the request when no valid token is present
const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized("Authentication required");
  const payload = verifyToken(token);
  if (typeof payload.sub !== "string" || !UUID_REGEX.test(payload.sub)) {
    throw ApiError.unauthorized("Invalid token");
  }
  req.user = await loadUser(payload.sub);
  next();
});
// Lenient variant: attaches req.user when a valid token exists, otherwise
// continues anonymously (used for public catalog endpoints)
const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    if (err.statusCode === 401) return next();
    throw err;
  }

  if (typeof payload.sub !== "string" || !UUID_REGEX.test(payload.sub)) {
    return next();
  }

  try {
    req.user = await loadUser(payload.sub);
  } catch (err) {
    if (err.statusCode === 401) return next();
    throw err;
  }

  next();
});
module.exports = { authenticate, optionalAuth };