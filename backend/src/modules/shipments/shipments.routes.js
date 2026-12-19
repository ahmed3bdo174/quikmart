// Shipment routes. Customers can read the shipment for their own order;
// all management requires admin IP + role + orders.manage permission.
const express = require("express");
const controller = require("./shipments.controller");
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
  createShipmentValidation,
  listShipmentsValidation,
  shipmentIdValidation,
  updateShipmentValidation,
  updateShipmentStatusValidation,
  orderShipmentValidation,
} = require("./shipments.validation");
const router = express.Router();
const adminGuard = [
  adminIpWhitelist,
  authenticate,
  requireAdmin,
  requirePermission("orders.manage"),
];
router.get(
  "/orders/:orderId",
  authenticate,
  validate(orderShipmentValidation),
  controller.getForOrder
);
router.get("/", ...adminGuard, validate(listShipmentsValidation), controller.list);
router.post(
  "/",
  ...adminGuard,
  validate(createShipmentValidation),
  controller.create
);
router.get(
  "/:id",
  ...adminGuard,
  validate(shipmentIdValidation),
  controller.getOne
);
router.patch(
  "/:id",
  ...adminGuard,
  validate(updateShipmentValidation),
  controller.updateDetails
);
router.patch(
  "/:id/status",
  ...adminGuard,
  validate(updateShipmentStatusValidation),
  controller.updateStatus
);
module.exports = router;