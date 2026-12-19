// Post-login redirect sanitization. Only same-origin absolute paths are
// allowed — this blocks open-redirect attacks via ?redirect=//evil.com,
// backslashes, control chars, and loops back into /login|/register.
const BLOCKED_PREFIXES = ["/login", "/register"];
// Returns a safe internal path or the fallback
export const getSafeRedirect = (value, fallback = "/") => {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex -- intentionally rejecting control chars in redirect targets
  if (value.includes("\\") || /[\u0000-\u001f]/.test(value)) return fallback;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    if (BLOCKED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
};
export const isAdminRedirect = (value) => {
  if (typeof value !== "string") return false;
  const pathname = value.split(/[?#]/, 1)[0];
  return pathname === "/admin" || pathname.startsWith("/admin/");
};
// Builds the /login?redirect=... URL preserving the attempted path+query
export const buildLoginRedirect = (location) =>
  `/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`;