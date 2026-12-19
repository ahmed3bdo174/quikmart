// HTTP(S) server entry point: connects to Postgres, verifies mail,
// starts background jobs, and handles graceful shutdown on signals.
const http = require("http");
const https = require("https");
const fs = require("fs");
const env = require("./config/env");
const { connectDB, closeDB } = require("./config/db");
const { verifyMailer } = require("./config/mailer");
const { startJobs, stopJobs } = require("./jobs");
const lifecycle = require("./utils/lifecycle");
const app = require("./app");
const SHUTDOWN_TIMEOUT_MS = 15000;
const start = async () => {
  // DB connection is required before accepting traffic
  await connectDB();
  try {
    await verifyMailer();
  } catch (err) {
    console.warn("Mail server check failed:", err.message);
  }
  // HTTPS is only enabled when both key and cert paths are configured
  const useHttps = Boolean(env.https.keyPath && env.https.certPath);
  let server;
  if (useHttps) {
    const tls = { key: fs.readFileSync(env.https.keyPath), cert: fs.readFileSync(env.https.certPath) };
    if (env.https.caPath) tls.ca = fs.readFileSync(env.https.caPath);
    server = https.createServer(tls, app);
  } else {
    server = http.createServer(app);
  }
  // Timeouts tuned slightly above typical proxy/load-balancer defaults
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 30000;
  server.listen(env.port, () => {
    console.log(`Server running on ${useHttps ? "https" : "http"}://localhost:${env.port} (${env.nodeEnv}).`);
  });
  if (env.jobs.enabled) startJobs();
  const shutdown = (signal, exitCode = 0) => {
    if (lifecycle.isShuttingDown()) return;
    lifecycle.setShuttingDown();
    console.log(`${signal} received. Shutting down gracefully...`);
    // Force-exit if in-flight requests don't drain in time
    const forceTimer = setTimeout(() => {
      console.error("Graceful shutdown timed out. Forcing exit.");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref();
    stopJobs();
    server.close(async () => {
      try {
        await closeDB();
        process.exit(exitCode);
      } catch (err) {
        console.error("Error while closing the database pool:", err.message);
        process.exit(1);
      }
    });
    // Close idle keep-alive connections so server.close() can finish
    if (typeof server.closeIdleConnections === "function") {
      server.closeIdleConnections();
    }
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
  });
  process.on("uncaughtException", (err) => {
    console.error("Uncaught exception:", err);
    shutdown("uncaughtException", 1);
  });
};
start().catch((err) => {
  console.error("Failed to start the server:", err);
  process.exit(1);
});