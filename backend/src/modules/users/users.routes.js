// Admin-only user management. Every route requires admin IP whitelist,
// authenticated admin role, and the users.manage permission.
const express = require("express");
const controller = require("./users.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { requireAdmin } = require("../../middlewares/admin.middleware");
const {
  requirePermission,
} = require("../../middlewares/permissions.middleware");
const {
  adminIpWhitelist,
} = require("../../middlewares/ipWhiteList.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  listUsersValidation,
  userIdValidation,
  updateUserValidation,
} = require("./users.validation");
const router = express.Router();
router.use(
  adminIpWhitelist,
  authenticate,
  requireAdmin,
  requirePermission("users.manage")
);
router.get("/", validate(listUsersValidation), controller.list);
router.get("/:id", validate(userIdValidation), controller.getOne);
router.patch("/:id", validate(updateUserValidation), controller.update);
module.exports = router;