// Background job scheduler. Each job runs inside a transaction guarded by a
// Postgres advisory lock, so only one app instance executes it at a time.
const env = require("../config/env");
const { withTransaction } = require("../config/db");
const ordersService = require("../modules/orders/orders.service");
const JOBS = [
  {
    name: "cleanup-idempotency-keys",
    lockKey: 7001,
    intervalMs: 60 * 60 * 1000,
    run: async (client) => {
      const { rowCount } = await client.query(
        `DELETE FROM idempotency_keys WHERE expires_at < CURRENT_TIMESTAMP`
      );
      return rowCount > 0 ? { deleted: rowCount } : null;
    },
  },
  {
    name: "expire-unpaid-online-orders",
    lockKey: 7002,
    intervalMs: 60 * 1000,
    run: async () => {
      const result = await ordersService.expireUnpaidOnlineOrders({
        olderThanMinutes: env.jobs.orderPaymentTimeoutMinutes,
      });
      return result.cancelled > 0 ? result : null;
    },
  },
];
// Tracks in-flight jobs so overlapping interval ticks don't double-run them
const running = new Set();
const timers = [];
const runJob = async (job) => {
  if (running.has(job.name)) return;
  running.add(job.name);
  try {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT pg_try_advisory_xact_lock($1) AS locked`,
        [job.lockKey]
      );
      if (!rows[0].locked) return null;
      return job.run(client);
    });
    if (result) console.log(`[job:${job.name}]`, result);
  } catch (err) {
    console.error(`[job:${job.name}] failed:`, err.message);
  } finally {
    running.delete(job.name);
  }
};
const startJobs = () => {
  for (const job of JOBS) {
    // unref() keeps job timers from holding the process open during shutdown
    timers.push(setTimeout(() => runJob(job), 5000).unref());
    timers.push(setInterval(() => runJob(job), job.intervalMs).unref());
  }
  console.log(`Background jobs started (${JOBS.length}).`);
};
const stopJobs = () => {
  for (const timer of timers) {
    clearTimeout(timer);
    clearInterval(timer);
  }
  timers.length = 0;
};
module.exports = { startJobs, stopJobs };