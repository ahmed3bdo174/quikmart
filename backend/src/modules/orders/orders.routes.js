// Order routes. Customer routes require auth; /admin/* routes additionally
// require admin IP + role + orders.manage permission. Order creation is
// rate-limited and requires an Idempotency-Key header.
const express = require("express");
const controller = require("./orders.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { requireAdmin } = require("../../middlewares/admin.middleware");
const {
  requirePermission,
} = require("../../middlewares/permissions.middleware");
const {
  adminIpWhitelist,
} = require("../../middlewares/ipWhiteList.middleware");
const { strictLimiter, searchLimiter } = require("../../middlewares/ratelimiter.middleware");
const { idempotent } = require("../../middlewares/idempotency.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  createOrderValidation,
  listOrdersValidation,
  orderIdValidation,
  adminListOrdersValidation,
  updateOrderStatusValidation,
} = require("./orders.validation");
const router = express.Router();
const adminGuard = [
  adminIpWhitelist,
  authenticate,
  requireAdmin,
  requirePermission("orders.manage"),
];
// Admin routes are registered BEFORE /:id so "admin" isn't captured as an id
router.get(
  "/admin",
  ...adminGuard,
  validate(adminListOrdersValidation),
  controller.adminList
);
router.get(
  "/admin/:id",
  ...adminGuard,
  validate(orderIdValidation),
  controller.adminGet
);
router.patch(
  "/admin/:id/status",
  ...adminGuard,
  validate(updateOrderStatusValidation),
  controller.adminUpdateStatus
);
router.post(
  "/",
  authenticate,
  strictLimiter,
  validate(createOrderValidation),
  idempotent(),
  controller.create
);
router.get(
  "/",
  authenticate,
  searchLimiter,
  validate(listOrdersValidation),
  controller.list
);
router.get(
  "/:id",
  authenticate,
  validate(orderIdValidation),
  controller.getOne
);
router.post(
  "/:id/cancel",
  authenticate,
  validate(orderIdValidation),
  controller.cancel
);
module.exports = router;