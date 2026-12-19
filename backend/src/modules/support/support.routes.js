const express = require("express");
const controller = require("./support.controller");
const { createLimiter } = require("../../middlewares/ratelimiter.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const { supportRequestValidation } = require("./support.validation");

const router = express.Router();
const supportLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many support requests. Please try again later",
});

router.post("/", supportLimiter, validate(supportRequestValidation), controller.submit);

module.exports = router;
