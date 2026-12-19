// Centralized error handling: converts ApiError, zod, JWT, body-parser and
// Postgres errors into consistent JSON responses.
const env = require("../config/env");
const ApiError = require("../utils/ApiError");
// Maps Postgres SQLSTATE codes to client-facing ApiErrors
const PG_ERRORS = {
  "23505": () => ApiError.conflict("Resource already exists"),
  "23503": () =>
    ApiError.conflict("Operation conflicts with a related record"),
  "23514": () => ApiError.badRequest("Value violates a data rule"),
  "23502": () => ApiError.badRequest("A required field is missing"),
  "22P02": () => ApiError.badRequest("Invalid input format"),
  "22001": () => ApiError.badRequest("Value is too long"),
};
const normalizeError = (err) => {
  // Already an ApiError: pass through untouched
  if (err instanceof ApiError) return err;
  switch (err?.name) {
    case "ZodError":
      return ApiError.badRequest(
        "Validation failed",
        err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        }))
      );
    case "TokenExpiredError":
      return ApiError.unauthorized("Token expired");
    case "JsonWebTokenError":
    case "NotBeforeError":
      return ApiError.unauthorized("Invalid token");
  }
  if (err?.type === "entity.parse.failed") {
    return ApiError.badRequest("Malformed JSON body");
  }
  if (err?.type === "entity.too.large") {
    return new ApiError(413, "Request body too large");
  }
  if (typeof err?.code === "string" && PG_ERRORS[err.code]) {
    const apiError = PG_ERRORS[err.code]();
    // Constraint details help debugging but are hidden in production
    if (!env.isProduction) {
      apiError.details = { constraint: err.constraint, detail: err.detail };
    }
    return apiError;
  }
  // Unknown errors fall through to a generic 500
  return null;
};
const notFound = (req, res, next) => {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
};
const errorHandler = (err, req, res, next) => {
  // If headers are already sent we can't write a JSON error; delegate to Express
  if (res.headersSent) return next(err);
  const normalized = normalizeError(err);
  const apiError = normalized || ApiError.internal();
  // Log server errors and unexpected failures; client errors are expected noise
  if (!normalized || apiError.statusCode >= 500) {
    console.error(`[${req.id}] [${req.method} ${req.originalUrl}]`, err);
  }
  const body = {
    status: apiError.status,
    message: apiError.message,
  };
  if (apiError.details) body.details = apiError.details;
  // Stack traces are only exposed outside production
  if (!env.isProduction) body.stack = err?.stack;
  res.status(apiError.statusCode).json(body);
};
module.exports = { notFound, errorHandler };