// Shared axios instance for all API calls. baseURL defaults to "/api" (Vite
// proxies it to the backend in dev); set VITE_API_URL to bypass the proxy.
// withCredentials sends the httpOnly auth cookie on every request.
import axios from "axios";
const API_URL = import.meta.env.VITE_API_URL ?? "/api";
// Origin for resolving relative asset URLs (e.g. /uploads/...)
const API_ORIGIN = import.meta.env.VITE_API_ORIGIN ?? "";
export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 30000,
});
// Normalized error shape thrown for every failed request so callers never
// have to dig into axios's error structure
export class ApiClientError extends Error {
  constructor({ status, message, details = null, requestId = null }) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.details = details;
    this.requestId = requestId;
  }
  get isNetworkError() {
    return this.status === 0;
  }
}
// Registered by Providers to clear auth state on 401. Set a request's
// `skipUnauthorizedHandler` config flag to opt out (e.g. the login call).
let unauthorizedHandler = null;
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};
// Fallback copy when the server didn't provide a usable message
const defaultMessage = (status, code) => {
  if (code === "ECONNABORTED") return "The request timed out. Please try again";
  if (status === 0) return "Network error. Please check your connection";
  if (status >= 500) return "Server error. Please try again later";
  return "Request failed";
};
// Response interceptor: converts axios errors into ApiClientError, preserves
// cancellations, and fires the 401 handler for expired sessions
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const response = error.response;
    const status = response?.status ?? 0;
    const message =
      typeof response?.data?.message === "string"
        ? response.data.message
        : defaultMessage(status, error.code);
    const apiError = new ApiClientError({
      status,
      message,
      details: response?.data?.details ?? null,
      requestId: response?.headers?.["x-request-id"] ?? null,
    });
    if (
      status === 401 &&
      !error.config?.skipUnauthorizedHandler &&
      unauthorizedHandler
    ) {
      unauthorizedHandler();
    }
    return Promise.reject(apiError);
  }
);
// ---- Response helpers shared by the *.api.js modules ----
// Unwraps the backend's { status, data } envelope
export const unwrap = (response) => response.data?.data;
// Picks one named key out of the unwrapped data payload
export const pick = (key) => (response) => response.data?.data?.[key];
// For endpoints that return 204 No Content
export const noContent = () => undefined;
// Drops undefined/null/"" params so they aren't sent as empty query strings
export const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ""
    )
  );
// Safe message extraction for toasts; only ApiClientError carries a message
export const getErrorMessage = (error, fallback = "Something went wrong") =>
  error instanceof ApiClientError ? error.message : fallback;
// Flattens Zod-style validation details ([{path, message}]) into a
// { fieldName: message } map for form error display
export const getFieldErrors = (error) => {
  if (!Array.isArray(error?.details)) return {};
  return error.details.reduce((fields, item) => {
    if (item?.path && !fields[item.path]) fields[item.path] = item.message;
    return fields;
  }, {});
};
// Resolves backend-relative paths ("/uploads/x.jpg") against the API origin;
// passes through absolute URLs and returns null for anything else
export const assetUrl = (path) => {
  if (typeof path !== "string") return null;
  if (path.startsWith("/") && !path.startsWith("//")) return `${API_ORIGIN}${path}`;
  if (/^https?:\/\//i.test(path)) return path;
  return null;
};