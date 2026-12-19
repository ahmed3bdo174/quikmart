// Address routes: all endpoints require authentication and operate only on
// the current user's own addresses (ownership enforced in the service layer).
const express = require("express");
const controller = require("./addresses.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const {
  createAddressValidation,
  updateAddressValidation,
  addressIdValidation,
} = require("./addresses.validation");
const router = express.Router();
// authenticate applies to every route in this router
router.use(authenticate);
router.get("/", controller.list);
router.post("/", validate(createAddressValidation), controller.create);
router.get("/:id", validate(addressIdValidation), controller.getOne);
router.patch("/:id", validate(updateAddressValidation), controller.update);
router.patch(
  "/:id/default",
  validate(addressIdValidation),
  controller.setDefault
);
router.delete("/:id", validate(addressIdValidation), controller.remove);
module.exports = router;