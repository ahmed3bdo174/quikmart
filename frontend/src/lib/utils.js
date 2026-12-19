// Shared helpers. `cn` (clsx + tailwind-merge) is re-exported for
// className composition throughout the app.
export { cn } from "cn";

// Normalizes list endpoints that may return a bare array OR an envelope
// like { items: [...] } / { products: [...] } — tries each key in order
export const pickList = (data, ...keys) => {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  return [];
};

// Finds the pagination total under common key names; null when absent
export const pickTotal = (data, fallbackKey = "total") => {
  const value = data?.[fallbackKey] ?? data?.totalCount ?? data?.count;
  return typeof value === "number" ? value : null;
};

// Returns the non-array fields of a response object (pagination meta etc.)
export const pickMeta = (data) =>
  data && !Array.isArray(data) && typeof data === "object"
    ? Object.fromEntries(
        Object.entries(data).filter(([, v]) => !Array.isArray(v))
      )
    : {};
