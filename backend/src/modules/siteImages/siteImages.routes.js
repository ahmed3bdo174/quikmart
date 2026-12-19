const express = require("express");
const controller = require("./siteImages.controller");
const { validate } = require("../../middlewares/validate.middleware");
const { listSiteImagesValidation } = require("./siteImages.validation");

const router = express.Router();

router.get("/", validate(listSiteImagesValidation), controller.list);

module.exports = router;
