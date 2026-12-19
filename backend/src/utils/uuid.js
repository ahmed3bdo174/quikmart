// Loose UUID validator for request payloads/params.
// Postgres accepts any RFC-4122-shaped uuid, including non-v4 versions —
// the seed data uses md5-derived ids that zod's strict .uuid() rejects
// (it enforces version/variant bits). We validate shape only; SQL params
// keep queries injection-safe regardless.
const { z } = require("zod");
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (message = "Invalid uuid") => z.string().regex(UUID_RE, message);
module.exports = { uuid };
