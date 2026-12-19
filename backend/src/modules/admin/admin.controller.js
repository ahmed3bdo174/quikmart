// Thin HTTP layer for admin permission management.
const asyncHandler = require("../../utils/asyncHandler");
const adminService = require("./admin.service");
const listPermissions = asyncHandler(async (req, res) => {
  const permissions = await adminService.listPermissions();
  res.json({ status: "success", data: { permissions } });
});
const myPermissions = asyncHandler(async (req, res) => {
  const permissions = await adminService.getMyPermissions(req.user.id);
  res.json({ status: "success", data: { permissions } });
});
const getAdminPermissions = asyncHandler(async (req, res) => {
  const data = await adminService.getAdminPermissions(req.params.userId);
  res.json({ status: "success", data });
});
const grant = asyncHandler(async (req, res) => {
  const data = await adminService.grant(
    req.user,
    req.params.userId,
    req.body
  );
  res.status(201).json({ status: "success", data });
});
const revoke = asyncHandler(async (req, res) => {
  const data = await adminService.revoke(
    req.user,
    req.params.userId,
    req.params.code
  );
  res.json({ status: "success", data });
});
// Dashboard analytics payload (totals, sales series, status counts, top products)
const stats = asyncHandler(async (req, res) => {
  const data = await adminService.getStats();
  res.json({ status: "success", data });
});
module.exports = {
  listPermissions,
  myPermissions,
  getAdminPermissions,
  grant,
  revoke,
  stats,
};