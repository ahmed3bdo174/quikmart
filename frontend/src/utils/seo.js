// SEO constants shared across the storefront. SITE_URL should be the
// public origin (e.g. https://shop.example.com) so canonical URLs and
// Open Graph tags resolve correctly; it falls back to the dev server.
export const SITE_NAME = "QuikMart";
export const SITE_URL =
  import.meta.env.VITE_SITE_URL ?? "http://localhost:5173";
export const DEFAULT_DESCRIPTION =
  "QuikMart — shop quality products online with fast delivery, easy checkout, and secure payments.";
// Build an absolute canonical/OG URL from a site-relative path
export const absoluteUrl = (path = "/") => `${SITE_URL}${path}`;
