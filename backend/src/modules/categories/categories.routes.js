// Category routes. Reads are public (optionally filtered by permission in the
// controller); writes require admin IP + auth + products.manage permission.
const express = require("express");
const controller = require("./categories.controller");
const {
  authenticate,
  optionalAuth,
} = require("../../middlewares/auth.middleware");
const { requireAdmin } = require("../../middlewares/admin.middleware");
const {
  requirePermission,
} = require("../../middlewares/permissions.middleware");
const {
  adminIpWhitelist,
} = require("../../middlewares/ipWhiteList.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const { searchLimiter } = require("../../middlewares/ratelimiter.middleware");
const {
  listCategoriesValidation,
  categorySlugValidation,
  createCategoryValidation,
  updateCategoryValidation,
  categoryIdValidation,
} = require("./categories.validation");
const router = express.Router();
const adminGuard = [
  adminIpWhitelist,
  authenticate,
  requireAdmin,
  requirePermission("products.manage"),
];
router.get(
  "/",
  optionalAuth,
  searchLimiter,
  validate(listCategoriesValidation),
  controller.list
);
router.get(
  "/:slug",
  optionalAuth,
  validate(categorySlugValidation),
  controller.getBySlug
);
router.post(
  "/",
  ...adminGuard,
  validate(createCategoryValidation),
  controller.create
);
router.patch(
  "/:id",
  ...adminGuard,
  validate(updateCategoryValidation),
  controller.update
);
router.delete(
  "/:id",
  ...adminGuard,
  validate(categoryIdValidation),
  controller.remove
);
module.exports = router;