// Admin settings controller: handle get/update requests for store configuration
const settingsService = require("./settings.service");
const ApiError = require("../../utils/ApiError");

// GET /api/admin/settings - Get all settings
const getSettings = async (req, res, next) => {
  try {
    const settings = await settingsService.getSettings();
    res.json({ status: "success", data: { settings } });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/settings/:key - Get a single setting
const getSetting = async (req, res, next) => {
  try {
    const { key } = req.params;
    const value = await settingsService.getSetting(key);
    if (value === null) {
      throw ApiError.notFound(`Setting '${key}' not found`);
    }
    res.json({ status: "success", data: { key, value } });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings/:key - Update a single setting
const updateSetting = async (req, res, next) => {
  try {
    const { key } = req.params;
    const { value } = req.body;
    const result = await settingsService.updateSetting(key, value, req.user.id);
    res.json({ status: "success", data: result });
  } catch (err) {
    next(err);
  }
};

// PUT /api/admin/settings - Update multiple settings
const updateSettings = async (req, res, next) => {
  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== "object") {
      throw ApiError.badRequest("Settings object is required");
    }
    const results = await settingsService.updateSettings(settings, req.user.id);
    res.json({ status: "success", data: { updated: results } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getSettings,
  getSetting,
  updateSetting,
  updateSettings,
};
