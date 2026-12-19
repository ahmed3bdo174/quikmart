// Idempotency middleware: prevents duplicate processing of retried requests
// (e.g. order creation). The first request stores its response; replays with
// the same key return the stored response instead of running the handler again.
const crypto = require("crypto");
const { pool } = require("../config/db");
const ApiError = require("../utils/ApiError");
const KEY_REGEX = /^[A-Za-z0-9_-]{8,100}$/;
const TTL_HOURS = 24;
// Requests stuck "in_progress" longer than this are treated as crashed and retried
const STALE_IN_PROGRESS_SECONDS = 60;
// Hash of method + path + body detects key reuse with a different payload
const hashRequest = (req) =>
  crypto
    .createHash("sha256")
    .update(
      JSON.stringify([
        req.method,
        req.originalUrl.split("?")[0],
        req.body ?? null,
      ])
    )
    .digest("hex");
// Wraps res.json so the final response is persisted (or the key row deleted
// on failure) once the handler finishes writing it.
const trackResponse = (res, rowId) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    res.json = originalJson;
    const succeeded = res.statusCode >= 200 && res.statusCode < 300;
    const settle = succeeded
      ? pool.query(
          `UPDATE idempotency_keys
           SET status = 'completed', response_status = $2, response_body = $3::jsonb
           WHERE id = $1`,
          [rowId, res.statusCode, JSON.stringify(body ?? null)]
        )
      : pool.query(
          `DELETE FROM idempotency_keys WHERE id = $1 AND status = 'in_progress'`,
          [rowId]
        );
    settle
      .catch((err) =>
        console.error(`[${res.req?.id}] idempotency settle failed:`, err.message)
      )
      .finally(() => originalJson(body));
    return res;
  };
};
const idempotent =
  ({ required = true } = {}) =>
  async (req, res, next) => {
    try {
      const key = req.get("Idempotency-Key");
      if (!key) {
        if (required) {
          throw ApiError.badRequest("Idempotency-Key header is required");
        }
        return next();
      }
      if (!KEY_REGEX.test(key)) {
        throw ApiError.badRequest(
          "Idempotency-Key must be 8-100 characters: letters, numbers, hyphen or underscore"
        );
      }
      if (!req.user) throw ApiError.unauthorized("Authentication required");
      const userId = req.user.id;
      const requestHash = hashRequest(req);
      // Purge this user's expired keys for the same key before inserting
      await pool.query(
        `DELETE FROM idempotency_keys
         WHERE user_id = $1 AND idempotency_key = $2
           AND expires_at < CURRENT_TIMESTAMP`,
        [userId, key]
      );
      const { rows: inserted } = await pool.query(
        `INSERT INTO idempotency_keys
           (user_id, idempotency_key, request_method, request_path,
            request_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5,
                 CURRENT_TIMESTAMP + ($6::int * INTERVAL '1 hour'))
         ON CONFLICT (user_id, idempotency_key) DO NOTHING
         RETURNING id`,
        [
          userId,
          key,
          req.method,
          req.originalUrl.split("?")[0].slice(0, 255),
          requestHash,
          TTL_HOURS,
        ]
      );
      if (inserted[0]) {
        trackResponse(res, inserted[0].id);
        return next();
      }
      const { rows } = await pool.query(
        `SELECT id, request_hash, status, response_status, response_body,
                (created_at < CURRENT_TIMESTAMP
                   - ($3::int * INTERVAL '1 second')) AS is_stale
         FROM idempotency_keys
         WHERE user_id = $1 AND idempotency_key = $2`,
        [userId, key, STALE_IN_PROGRESS_SECONDS]
      );
      const existing = rows[0];
      if (!existing) {
        res.set("Retry-After", "1");
        throw ApiError.conflict("Please retry the request");
      }
      if (existing.request_hash !== requestHash) {
        throw ApiError.unprocessable(
          "This Idempotency-Key was already used with a different request"
        );
      }
      if (existing.status === "completed") {
        res.set("Idempotent-Replayed", "true");
        return res.status(existing.response_status).json(existing.response_body);
      }
      if (existing.is_stale) {
        const { rowCount } = await pool.query(
          `UPDATE idempotency_keys
           SET created_at = CURRENT_TIMESTAMP
           WHERE id = $1 AND status = 'in_progress'
             AND created_at < CURRENT_TIMESTAMP
                 - ($2::int * INTERVAL '1 second')`,
          [existing.id, STALE_IN_PROGRESS_SECONDS]
        );
        if (rowCount === 1) {
          trackResponse(res, existing.id);
          return next();
        }
      }
      res.set("Retry-After", "1");
      throw ApiError.conflict(
        "A request with this Idempotency-Key is still being processed"
      );
    } catch (err) {
      next(err);
    }
  };
module.exports = { idempotent };