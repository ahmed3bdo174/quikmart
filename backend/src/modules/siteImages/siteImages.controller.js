const asyncHandler = require("../../utils/asyncHandler");
const siteImagesService = require("./siteImages.service");

const list = asyncHandler(async (req, res) => {
  const siteImages = await siteImagesService.list(req.query);
  res.json({ status: "success", data: { siteImages } });
});

module.exports = { list };
