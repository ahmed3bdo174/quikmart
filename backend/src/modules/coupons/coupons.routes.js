// Public offer summaries and coupon previews; coupon management requires the
// admin IP allowlist, admin role, and coupons.manage permission.
const express = require("express");
const controller = require("./coupons.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { requireAdmin } = require("../../middlewares/admin.middleware");
const {
  requirePermission,
} = require("../../middlewares/permissions.middleware");
const {
  adminIpWhitelist,
} = require("../../middlewares/ipWhiteList.middleware");
const { strictLimiter } = require("../../middlewares/ratelimiter.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  listCouponsValidation,
  createCouponValidation,
  updateCouponValidation,
  couponIdValidation,
  applyCouponValidation,
} = require("./coupons.validation");
const router = express.Router();
const adminGuard = [
  adminIpWhitelist,
  authenticate,
  requireAdmin,
  requirePermission("coupons.manage"),
];
router.post(
  "/validate",
  authenticate,
  strictLimiter,
  validate(applyCouponValidation),
  controller.applyToCart
);
router.get("/offers", controller.listPublicOffers);
router.get("/", ...adminGuard, validate(listCouponsValidation), controller.list);
router.post(
  "/",
  ...adminGuard,
  validate(createCouponValidation),
  controller.create
);
router.get(
  "/:id",
  ...adminGuard,
  validate(couponIdValidation),
  controller.getOne
);
router.patch(
  "/:id",
  ...adminGuard,
  validate(updateCouponValidation),
  controller.update
);
router.delete(
  "/:id",
  ...adminGuard,
  validate(couponIdValidation),
  controller.remove
);
module.exports = router;