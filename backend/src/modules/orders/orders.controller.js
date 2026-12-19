// Thin HTTP layer for orders. Customer endpoints scope by req.user.id; admin
// endpoints are unscoped.
const asyncHandler = require("../../utils/asyncHandler");
const ordersService = require("./orders.service");
const create = asyncHandler(async (req, res) => {
  const order = await ordersService.createOrder(req.user.id, req.body);
  res.status(201).json({ status: "success", data: { order } });
});
const list = asyncHandler(async (req, res) => {
  // OWASP A09:2021 - Log search queries for security monitoring
  if (req.query.search) {
    console.log(`[SECURITY] Order search from ${req.ip} (user: ${req.user.id}): "${req.query.search}"`);
  }
  const result = await ordersService.list({
    ...req.query,
    userId: req.user.id,
  });
  res.json({ status: "success", data: result });
});
const getOne = asyncHandler(async (req, res) => {
  const order = await ordersService.getForUser(req.user.id, req.params.id);
  res.json({ status: "success", data: { order } });
});
const cancel = asyncHandler(async (req, res) => {
  const order = await ordersService.cancelByCustomer(
    req.user.id,
    req.params.id
  );
  res.json({ status: "success", data: { order } });
});
const adminList = asyncHandler(async (req, res) => {
  // OWASP A09:2021 - Log admin search queries for security monitoring
  if (req.query.search) {
    console.log(`[SECURITY] Admin order search from ${req.ip} (admin: ${req.user.id}): "${req.query.search}"`);
  }
  const result = await ordersService.list(req.query);
  res.json({ status: "success", data: result });
});
const adminGet = asyncHandler(async (req, res) => {
  const order = await ordersService.getAny(req.params.id);
  res.json({ status: "success", data: { order } });
});
const adminUpdateStatus = asyncHandler(async (req, res) => {
  const order = await ordersService.updateStatus(
    req.params.id,
    req.body.status
  );
  res.json({ status: "success", data: { order } });
});
module.exports = {
  create,
  list,
  getOne,
  cancel,
  adminList,
  adminGet,
  adminUpdateStatus,
};