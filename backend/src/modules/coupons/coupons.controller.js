// Thin HTTP layer for coupons.
const asyncHandler = require("../../utils/asyncHandler");
const couponsService = require("./coupons.service");
const list = asyncHandler(async (req, res) => {
  const result = await couponsService.list(req.query);
  res.json({ status: "success", data: result });
});
const listPublicOffers = asyncHandler(async (req, res) => {
  const offers = await couponsService.listPublicOffers();
  res.json({ status: "success", data: { offers } });
});
const getOne = asyncHandler(async (req, res) => {
  const coupon = await couponsService.getById(req.params.id);
  res.json({ status: "success", data: { coupon } });
});
const create = asyncHandler(async (req, res) => {
  const coupon = await couponsService.create(req.body);
  res.status(201).json({ status: "success", data: { coupon } });
});
const update = asyncHandler(async (req, res) => {
  const coupon = await couponsService.update(req.params.id, req.body);
  res.json({ status: "success", data: { coupon } });
});
const remove = asyncHandler(async (req, res) => {
  await couponsService.remove(req.params.id);
  res.status(204).end();
});
const applyToCart = asyncHandler(async (req, res) => {
  const result = await couponsService.previewForCart(req.user.id, req.body.code);
  res.json({ status: "success", data: result });
});
module.exports = {
  list,
  listPublicOffers,
  getOne,
  create,
  update,
  remove,
  applyToCart,
};