// Thin HTTP layer for categories. includeInactive is only honored for admins
// holding the products.manage permission.
const asyncHandler = require("../../utils/asyncHandler");
const categoriesService = require("./categories.service");
const {
  hasPermission,
} = require("../../middlewares/permissions.middleware");
// Gates visibility of inactive categories behind an admin permission check
const canSeeInactive = async (req) =>
  Boolean(req.query.includeInactive) &&
  req.user?.role === "admin" &&
  (await hasPermission(req.user.id, "products.manage"));
const list = asyncHandler(async (req, res) => {
  // OWASP A09:2021 - Log search queries for security monitoring
  if (req.query.q) {
    console.log(`[SECURITY] Category search from ${req.ip}: "${req.query.q}"`);
  }
  const categories = await categoriesService.list({
    includeInactive: await canSeeInactive(req),
    tree: Boolean(req.query.tree),
    q: req.query.q,
  });
  res.json({ status: "success", data: { categories } });
});
const getBySlug = asyncHandler(async (req, res) => {
  const category = await categoriesService.getBySlug(
    req.params.slug,
    await canSeeInactive(req)
  );
  res.json({ status: "success", data: { category } });
});
const create = asyncHandler(async (req, res) => {
  const category = await categoriesService.create(req.body);
  res.status(201).json({ status: "success", data: { category } });
});
const update = asyncHandler(async (req, res) => {
  const category = await categoriesService.update(req.params.id, req.body);
  res.json({ status: "success", data: { category } });
});
const remove = asyncHandler(async (req, res) => {
  await categoriesService.remove(req.params.id);
  res.status(204).end();
});
module.exports = { list, getBySlug, create, update, remove };