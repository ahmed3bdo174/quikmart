const { z } = require("zod");

const IMAGE_TYPES = [
  "category_icon",
  "feature_icon",
  "hero_banner",
  "promo_panel",
];

const listSiteImagesValidation = {
  query: z.object({
    imageType: z.enum(IMAGE_TYPES).optional(),
  }),
};

module.exports = { listSiteImagesValidation };
