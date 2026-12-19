// Auth endpoints. publicRequest opts calls out of the global 401 handler —
// login/register/me must not trigger a "session expired" redirect loop.
import { api, pick, noContent } from "./client";
const publicRequest = { skipUnauthorizedHandler: true };
export const authApi = {
  register: (payload) =>
    api.post("/auth/register", payload, publicRequest).then(pick("user")),
  login: (payload) =>
    api.post("/auth/login", payload, publicRequest).then(pick("user")),
  logout: () => api.post("/auth/logout", null, publicRequest).then(noContent),
  me: (options) =>
    api.get("/auth/me", { ...publicRequest, ...options }).then(pick("user")),
  updateProfile: (payload) => api.patch("/auth/me", payload).then(pick("user")),
  changePassword: (payload) =>
    api
      .post("/auth/change-password", payload)
      .then((response) => response.data?.message),
  requestPasswordResetCode: (payload) =>
    api
      .post("/auth/forgot-password", payload, publicRequest)
      .then((response) => response.data?.message),
  resetPassword: (payload) =>
    api
      .post("/auth/reset-password", payload, publicRequest)
      .then((response) => response.data?.message),
};