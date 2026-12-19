// Thin HTTP layer for the cart. Mutations return the full updated cart so the
// client can replace its state without a refetch.
const asyncHandler = require("../../utils/asyncHandler");
const cartService = require("./cart.service");
const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user.id);
  res.json({ status: "success", data: { cart } });
});
const addItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addItem(req.user.id, req.body);
  res.status(201).json({ status: "success", data: { cart } });
});
const updateItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateItem(
    req.user.id,
    req.params.itemId,
    req.body.quantity
  );
  res.json({ status: "success", data: { cart } });
});
const removeItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeItem(req.user.id, req.params.itemId);
  res.json({ status: "success", data: { cart } });
});
const clearCart = asyncHandler(async (req, res) => {
  const cart = await cartService.clearCart(req.user.id);
  res.json({ status: "success", data: { cart } });
});
module.exports = { getCart, addItem, updateItem, removeItem, clearCart };