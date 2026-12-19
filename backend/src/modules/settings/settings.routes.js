// Public settings routes: expose store configuration for checkout
const express = require("express");
const controller = require("./settings.controller");
const router = express.Router();

// Public endpoint for checkout to display shipping/COD fees
router.get("/public", controller.getPublicSettings);

module.exports = router;
