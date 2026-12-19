// Unauthenticated liveness/readiness probes used by orchestrators and uptime
// checks. Mounted at the app root (outside /api) before security middleware.
const express = require("express");
const { pool } = require("../../config/db");
const asyncHandler = require("../../utils/asyncHandler");
const { isShuttingDown } = require("../../utils/lifecycle");
const router = express.Router();
// Liveness: process is up (no dependency checks)
router.get("/health", (req, res) => {
  res.json({ status: "ok", uptime: Math.round(process.uptime()) });
});
// Readiness: verifies DB connectivity and that shutdown hasn't started
router.get(
  "/ready",
  asyncHandler(async (req, res) => {
    if (isShuttingDown()) {
      return res.status(503).json({ status: "shutting_down" });
    }
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ready" });
    } catch (err) {
      res.status(503).json({ status: "unavailable" });
    }
  })
);
module.exports = router;