// Thin HTTP layer for products, variants and images. includeInactive is only
// honored for admins holding products.manage.
const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const productsService = require("./products.service");
const {
  hasPermission,
} = require("../../middlewares/permissions.middleware");
const { addImagesBodySchema } = require("./products.validation");
// Gates visibility of inactive products behind an admin permission check
const canSeeInactive = async (req) =>
  Boolean(req.query.includeInactive) &&
  req.user?.role === "admin" &&
  (await hasPermission(req.user.id, "products.manage"));
const list = asyncHandler(async (req, res) => {
  // OWASP A09:2021 - Log search queries for security monitoring
  if (req.query.q) {
    console.log(`[SECURITY] Search query from ${req.ip}: "${req.query.q}"`);
  }
  const result = await productsService.list(req.query, {
    includeInactive: await canSeeInactive(req),
  });
  res.json({ status: "success", data: result });
});
const getBySlug = asyncHandler(async (req, res) => {
  const product = await productsService.getDetail(
    { slug: req.params.slug },
    { includeInactive: await canSeeInactive(req) }
  );
  res.json({ status: "success", data: { product } });
});
const create = asyncHandler(async (req, res) => {
  const product = await productsService.create(req.body);
  res.status(201).json({ status: "success", data: { product } });
});
const update = asyncHandler(async (req, res) => {
  const product = await productsService.update(req.params.id, req.body);
  res.json({ status: "success", data: { product } });
});
const remove = asyncHandler(async (req, res) => {
  await productsService.remove(req.params.id);
  res.status(204).end();
});
const addVariant = asyncHandler(async (req, res) => {
  const product = await productsService.addVariant(req.params.id, req.body);
  res.status(201).json({ status: "success", data: { product } });
});
const updateVariant = asyncHandler(async (req, res) => {
  const product = await productsService.updateVariant(
    req.params.id,
    req.params.variantId,
    req.body
  );
  res.json({ status: "success", data: { product } });
});
const removeVariant = asyncHandler(async (req, res) => {
  const product = await productsService.removeVariant(
    req.params.id,
    req.params.variantId
  );
  res.json({ status: "success", data: { product } });
});
const addImages = asyncHandler(async (req, res) => {
  const files = req.files || [];
  try {
    if (files.length === 0) {
      throw ApiError.badRequest("At least one image is required");
    }
    // multipart fields arrive as strings; validate variantId separately
    const { variantId } = addImagesBodySchema.parse(req.body);
    const images = await productsService.addImages(
      req.params.id,
      files,
      variantId
    );
    res.status(201).json({ status: "success", data: { images } });
  } catch (err) {
    // Clean up uploaded files when the DB write fails so no orphans remain
    await productsService.deleteFiles(files.map((file) => file.path));
    throw err;
  }
});
const setPrimaryImage = asyncHandler(async (req, res) => {
  const product = await productsService.setPrimaryImage(
    req.params.id,
    req.params.imageId
  );
  res.json({ status: "success", data: { product } });
});
const removeImage = asyncHandler(async (req, res) => {
  const product = await productsService.removeImage(
    req.params.id,
    req.params.imageId
  );
  res.json({ status: "success", data: { product } });
});
module.exports = {
  list,
  getBySlug,
  create,
  update,
  remove,
  addVariant,
  updateVariant,
  removeVariant,
  addImages,
  setPrimaryImage,
  removeImage,
};