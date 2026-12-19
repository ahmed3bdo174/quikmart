// Admin permission-management routes. Every endpoint requires an admin role,
// an IP allowlist match, and (for writes) a stricter rate limit.
const express = require("express");
const controller = require("./admin.controller");
const settingsController = require("./settings.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { requireAdmin } = require("../../middlewares/admin.middleware");
const {
  adminIpWhitelist,
} = require("../../middlewares/ipWhiteList.middleware");
const { strictLimiter } = require("../../middlewares/ratelimiter.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  adminPermissionsValidation,
  grantPermissionValidation,
  revokePermissionValidation,
} = require("./admin.validation");
const router = express.Router();
// Router-wide guard chain: IP allowlist -> authenticated -> admin role
router.use(adminIpWhitelist, authenticate, requireAdmin);
router.get("/permissions", controller.listPermissions);
router.get("/me/permissions", controller.myPermissions);
// Aggregate dashboard stats — available to any authenticated admin
router.get("/stats", controller.stats);
// Store settings (shipping fees, COD fees, etc.)
router.get("/settings", settingsController.getSettings);
router.get("/settings/:key", settingsController.getSetting);
router.put("/settings/:key", strictLimiter, settingsController.updateSetting);
router.put("/settings", strictLimiter, settingsController.updateSettings);
router.get(
  "/admins/:userId/permissions",
  validate(adminPermissionsValidation),
  controller.getAdminPermissions
);
router.post(
  "/admins/:userId/permissions",
  strictLimiter,
  validate(grantPermissionValidation),
  controller.grant
);
router.delete(
  "/admins/:userId/permissions/:code",
  strictLimiter,
  validate(revokePermissionValidation),
  controller.revoke
);
module.exports = router;