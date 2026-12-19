// Public settings controller: expose shipping/COD fees for checkout display
const settingsService = require("../admin/settings.service");
const env = require("../../config/env");

// GET /api/settings/public - Get public-facing settings (shipping fees, COD fees)
const getPublicSettings = async (req, res, next) => {
  try {
    const [shippingFee, freeShippingThreshold, codFee] = await Promise.all([
      settingsService.getSetting("shipping_fee"),
      settingsService.getSetting("free_shipping_threshold"),
      settingsService.getSetting("cod_fee"),
    ]);
    
    res.json({
      status: "success",
      data: {
        shippingFee: Number(shippingFee ?? env.shipping.fee),
        freeShippingThreshold: Number(freeShippingThreshold ?? env.shipping.freeThreshold),
        codFee: Number(codFee ?? 0),
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicSettings,
};
