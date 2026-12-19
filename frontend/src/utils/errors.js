// Error-handling helpers built on ApiClientError. Centralizes the checks
// every page/mutation needs: is it an API error, what status, is it a cancel,
// and how to surface it (field errors vs toast).
import axios from "axios";
import { toast } from "sonner";
import { ApiClientError, getErrorMessage, getFieldErrors } from "@/api/client";
// True when the error came through the axios interceptor (has .status/.details)
export const isApiError = (error) => error instanceof ApiClientError;
// True when the API error carries one of the given HTTP statuses
export const hasStatus = (error, ...statuses) =>
  isApiError(error) && statuses.includes(error.status);
// True for axios-cancelled requests (component unmounted / query superseded)
export const isCancelled = (error) => axios.isCancel(error);
// Pushes server-side validation details into react-hook-form's setError so
// fields show inline messages; returns whether any fields were mapped
export const applyFieldErrors = (error, setError) => {
  const fields = Object.entries(getFieldErrors(error));
  for (const [name, message] of fields) {
    setError(name, { type: "server", message });
  }
  return fields.length > 0;
};
// Stock-conflict details: checkout returns { available } when an item can't
// be fulfilled; cart ops may return similar payloads
export const getAvailableStock = (error) =>
  typeof error?.details?.available === "number" ? error.details.available : null;
// Extracts per-item stock failures from checkout error details
export const getUnavailableItems = (error) =>
  Array.isArray(error?.details)
    ? error.details.filter((item) => item && item.productId)
    : [];
// The backend's x-request-id — shown to users as a support reference
export const getSupportReference = (error) =>
  isApiError(error) ? error.requestId : null;
// Standard toast.error wrapper. Silently ignores cancelled requests and 401s
// (the auth flow already handles those).
export const showError = (error, fallback) => {
  if (isCancelled(error) || hasStatus(error, 401)) return;
  toast.error(getErrorMessage(error, fallback));
};