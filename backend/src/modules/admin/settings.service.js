// Admin settings management: get and update store configuration
// (shipping fees, COD fees, free shipping threshold, etc.)
const { pool } = require("../../config/db");
const ApiError = require("../../utils/ApiError");

// Get all settings as a key-value object
const getSettings = async () => {
  const { rows } = await pool.query(
    `SELECT key, value, updated_at, updated_by
     FROM settings
     ORDER BY key`
  );
  const settings = {};
  for (const row of rows) {
    settings[row.key] = {
      value: row.value,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    };
  }
  return settings;
};

// Get a single setting value
const getSetting = async (key) => {
  const { rows } = await pool.query(
    `SELECT value FROM settings WHERE key = $1`,
    [key]
  );
  return rows[0]?.value ?? null;
};

// Update a setting value
const updateSetting = async (key, value, userId) => {
  // Validate that the setting exists
  const existing = await getSetting(key);
  if (existing === null) {
    throw ApiError.notFound(`Setting '${key}' not found`);
  }

  // Validate numeric settings
  if (["shipping_fee", "free_shipping_threshold", "cod_fee"].includes(key)) {
    const numValue = Number(value);
    if (isNaN(numValue) || numValue < 0) {
      throw ApiError.badRequest(`Setting '${key}' must be a non-negative number`);
    }
    value = numValue.toString();
  }

  await pool.query(
    `UPDATE settings
     SET value = $1, updated_at = CURRENT_TIMESTAMP, updated_by = $2
     WHERE key = $3`,
    [value, userId, key]
  );

  return { key, value };
};

// Update multiple settings at once
const updateSettings = async (updates, userId) => {
  const results = [];
  for (const [key, value] of Object.entries(updates)) {
    const result = await updateSetting(key, value, userId);
    results.push(result);
  }
  return results;
};

module.exports = {
  getSettings,
  getSetting,
  updateSetting,
  updateSettings,
};
