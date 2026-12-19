// Assigns a request ID: reuses a well-formed incoming X-Request-Id header
// (for tracing across services) or generates a UUID. Echoed back in the
// response header and used in error logs.
const crypto = require("crypto");
const REQUEST_ID_REGEX = /^[A-Za-z0-9_-]{8,64}$/;
const requestId = (req, res, next) => {
  const incoming = req.get("X-Request-Id");
  req.id =
    incoming && REQUEST_ID_REGEX.test(incoming)
      ? incoming
      : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
};
module.exports = requestId;