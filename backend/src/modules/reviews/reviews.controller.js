// Thin HTTP layer for product reviews.
const asyncHandler = require("../../utils/asyncHandler");
const reviewsService = require("./reviews.service");
const list = asyncHandler(async (req, res) => {
  const result = await reviewsService.listForProduct(
    req.params.productId,
    req.query
  );
  res.json({ status: "success", data: result });
});
const create = asyncHandler(async (req, res) => {
  const review = await reviewsService.create(
    req.user.id,
    req.params.productId,
    req.body
  );
  res.status(201).json({ status: "success", data: { review } });
});
const update = asyncHandler(async (req, res) => {
  const review = await reviewsService.update(
    req.user.id,
    req.params.id,
    req.body
  );
  res.json({ status: "success", data: { review } });
});
const remove = asyncHandler(async (req, res) => {
  await reviewsService.remove(req.user, req.params.id);
  res.status(204).end();
});
module.exports = { list, create, update, remove };