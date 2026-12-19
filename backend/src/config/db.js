// PostgreSQL connection pool and transaction helper.
const { Pool } = require("pg");
const env = require("./env");
const buildSsl = () => {
  if (!env.db.ssl) return false;
  if (env.db.sslCa) return { ca: env.db.sslCa, rejectUnauthorized: true };
  return { rejectUnauthorized: false };
};
const pool = new Pool({
  host: env.db.host,
  port: env.db.port,
  database: env.db.name,
  user: env.db.user,
  password: env.db.password,
  ssl: buildSsl(),
  max: env.db.poolMax,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  // Per-statement timeout prevents runaway queries from holding connections
  statement_timeout: env.db.statementTimeoutMs,
});
// Idle-client errors are logged but don't crash the process
pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL pool error:", err.message);
});
// Startup check: verifies credentials and network before serving traffic
const connectDB = async () => {
  const client = await pool.connect();
  try {
    await client.query("SELECT 1");
    console.log("PostgreSQL connected successfully.");
  } finally {
    client.release();
  }
};
// Runs fn(client) inside BEGIN/COMMIT; rolls back on any thrown error
const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      console.error("PostgreSQL rollback failed:", rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
};
const closeDB = async () => {
  await pool.end();
  console.log("PostgreSQL pool closed.");
};
module.exports = {
  pool,
  connectDB,
  withTransaction,
  closeDB,
};