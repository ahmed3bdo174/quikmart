const express = require("express");
const controller = require("./products.controller");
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
const { uploadProductImages } = require("../../middlewares/upload.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const { searchLimiter } = require("../../middlewares/ratelimiter.middleware");
const {
  listProductsValidation,
  productSlugValidation,
  createProductValidation,
  updateProductValidation,
  productIdValidation,
  createVariantValidation,
  updateVariantValidation,
  variantIdValidation,
  imageParamsValidation,
  addImagesParamsValidation,
} = require("./products.validation");
const router = express.Router();
const adminGuard = [
  adminIpWhitelist,
  authenticate,
  requireAdmin,
  requirePermission("products.manage"),
];
router.get("/", optionalAuth, searchLimiter, validate(listProductsValidation), controller.list);
router.get(
  "/:slug",
  optionalAuth,
  validate(productSlugValidation),
  controller.getBySlug
);
router.post(
  "/",
  ...adminGuard,
  validate(createProductValidation),
  controller.create
);
router.patch(
  "/:id",
  ...adminGuard,
  validate(updateProductValidation),
  controller.update
);
router.delete(
  "/:id",
  ...adminGuard,
  validate(productIdValidation),
  controller.remove
);
router.post(
  "/:id/variants",
  ...adminGuard,
  validate(createVariantValidation),
  controller.addVariant
);
router.patch(
  "/:id/variants/:variantId",
  ...adminGuard,
  validate(updateVariantValidation),
  controller.updateVariant
);
router.delete(
  "/:id/variants/:variantId",
  ...adminGuard,
  validate(variantIdValidation),
  controller.removeVariant
);
router.post(
  "/:id/images",
  ...adminGuard,
  validate(addImagesParamsValidation),
  uploadProductImages,
  controller.addImages
);
router.patch(
  "/:id/images/:imageId/primary",
  ...adminGuard,
  validate(imageParamsValidation),
  controller.setPrimaryImage
);
router.delete(
  "/:id/images/:imageId",
  ...adminGuard,
  validate(imageParamsValidation),
  controller.removeImage
);
module.exports = router;