// Thin HTTP layer for the customer wishlist.
const asyncHandler = require("../../utils/asyncHandler");
const wishlistService = require("./wishlist.service");
const list = asyncHandler(async (req, res) => {
  const items = await wishlistService.list(req.user.id);
  res.json({ status: "success", data: { items } });
});
const add = asyncHandler(async (req, res) => {
  // `created` distinguishes 201 (new item) from 200 (already in wishlist)
  const { created, ...item } = await wishlistService.add(req.user.id, req.body);
  res
    .status(created ? 201 : 200)
    .json({ status: "success", data: { item } });
});
const remove = asyncHandler(async (req, res) => {
  await wishlistService.remove(req.user.id, req.params.itemId);
  res.status(204).end();
});
module.exports = { list, add, remove };