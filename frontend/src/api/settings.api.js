// Settings API: public settings for checkout, admin settings for configuration
import { api, pick, unwrap } from "./client";

export const settingsApi = {
  // Public settings (shipping fees, COD fees) - no auth required
  getPublic: () => api.get("/settings/public").then(unwrap),

  // Admin settings - requires admin auth
  getAll: () =>
    api.get("/admin/settings").then((data) => pick("settings")(data)),

  get: (key) => api.get(`/admin/settings/${key}`).then(unwrap),

  update: (key, value) =>
    api.put(`/admin/settings/${key}`, { value }).then(unwrap),

  updateMany: (settings) =>
    api.put("/admin/settings", { settings }).then(unwrap),
};
