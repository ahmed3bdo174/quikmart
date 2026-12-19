// Admin permission-management endpoints: list all permissions, view the
// current admin's grants, and grant/revoke permissions on other admins.
import { api, pick, unwrap } from "./client";
export const adminApi = {
  listPermissions: (options) =>
    api.get("/admin/permissions", options).then(pick("permissions")),
  myPermissions: (options) =>
    api.get("/admin/me/permissions", options).then(pick("permissions")),
  // Aggregate dashboard stats: totals, 30-day sales series, status counts, top products
  stats: (options) => api.get("/admin/stats", options).then(unwrap),
  getAdminPermissions: (userId, options) =>
    api.get(`/admin/admins/${userId}/permissions`, options).then(unwrap),
  grant: ({ userId, permissionCode, canGrant }) =>
    api
      .post(`/admin/admins/${userId}/permissions`, { permissionCode, canGrant })
      .then(unwrap),
  revoke: ({ userId, code }) =>
    api
      .delete(
        `/admin/admins/${userId}/permissions/${encodeURIComponent(code)}`
      )
      .then(unwrap),
};