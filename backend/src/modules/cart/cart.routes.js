// Cart routes: all endpoints require authentication and operate on the
// current user's cart only.
const express = require("express");
const controller = require("./cart.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  addItemValidation,
  updateItemValidation,
  removeItemValidation,
} = require("./cart.validation");
const router = express.Router();
router.use(authenticate);
router.get("/", controller.getCart);
router.delete("/", controller.clearCart);
router.post("/items", validate(addItemValidation), controller.addItem);
router.patch(
  "/items/:itemId",
  validate(updateItemValidation),
  controller.updateItem
);
router.delete(
  "/items/:itemId",
  validate(removeItemValidation),
  controller.removeItem
);
module.exports = router;