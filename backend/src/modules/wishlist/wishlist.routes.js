// Wishlist routes — all require an authenticated customer.
const express = require("express");
const controller = require("./wishlist.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  addToWishlistValidation,
  wishlistItemValidation,
} = require("./wishlist.validation");
const router = express.Router();
router.use(authenticate);
router.get("/", controller.list);
router.post("/", validate(addToWishlistValidation), controller.add);
router.delete("/:itemId", validate(wishlistItemValidation), controller.remove);
module.exports = router;