// Database migration runner.
//
//   npm run db:migrate          # apply schema.sql + pending migrations
//   npm run db:migrate -- --seed  # also load database/seed.sql (dev data)
//
// Applies backend/database/schema.sql (idempotent — safe on fresh and
// existing databases), then every file in backend/database/migrations/
// in filename order. Applied migrations are tracked in the
// `schema_migrations` table so re-runs only pick up new files.
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const dbDir = path.join(__dirname, "..", "database");
const migrationsDir = path.join(dbDir, "migrations");
const wantSeed = process.argv.includes("--seed");

const pool = new Pool({
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME ?? "quikmart",
  user: process.env.DB_USER ?? "postgres",
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

const runSqlFile = (client, file) =>
  client.query(fs.readFileSync(file, "utf8"));

(async () => {
  const client = await pool.connect();
  try {
    // Tracking table lives outside migration transactions
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 1) Base schema — fully idempotent (IF NOT EXISTS everywhere)
    process.stdout.write("Applying schema.sql... ");
    await client.query("BEGIN");
    try {
      await runSqlFile(client, path.join(dbDir, "schema.sql"));
      await client.query("COMMIT");
      console.log("done");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }

    // 2) Pending migrations in filename order, each in its own transaction
    const { rows: applied } = await client.query(
      "SELECT filename FROM schema_migrations"
    );
    const appliedSet = new Set(applied.map((r) => r.filename));
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`skip  ${file} (already applied)`);
        continue;
      }
      process.stdout.write(`Applying ${file}... `);
      await client.query("BEGIN");
      try {
        await runSqlFile(client, path.join(migrationsDir, file));
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ($1)",
          [file]
        );
        await client.query("COMMIT");
        console.log("done");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    // 3) Optional dev seed
    if (wantSeed) {
      process.stdout.write("Applying seed.sql... ");
      await client.query("BEGIN");
      try {
        await runSqlFile(client, path.join(dbDir, "seed.sql"));
        await client.query("COMMIT");
        console.log("done");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log("Migrations complete.");
  } finally {
    client.release();
    await pool.end();
  }
})().catch((err) => {
  console.error("\nMigration failed:", err.message);
  process.exit(1);
});
