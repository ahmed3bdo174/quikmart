// Currency formatting helpers. Intl.NumberFormat instances are cached per
// locale|currency pair since constructing them is relatively expensive.
import { CURRENCY, LOCALE } from "./constants";
const formatters = new Map();
// Returns a cached Intl.NumberFormat for the given locale/currency
const getFormatter = (currency, locale) => {
  const cacheKey = `${locale}|${currency}`;
  if (!formatters.has(cacheKey)) {
    formatters.set(
      cacheKey,
      new Intl.NumberFormat(locale, { style: "currency", currency })
    );
  }
  return formatters.get(cacheKey);
};
// Formats a single amount; renders "—" for null/undefined/NaN
export const formatPrice = (
  amount,
  { currency = CURRENCY, locale = LOCALE } = {}
) => {
  const value = Number(amount);
  if (amount === null || amount === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return getFormatter(currency, locale).format(value);
};
// Formats a price range ("min – max"); collapses to a single price when the
// bounds are equal or one side is missing
export const formatPriceRange = (min, max, options) => {
  if (min === undefined || min === null) return formatPrice(max, options);
  if (max === undefined || max === null || Number(min) === Number(max)) {
    return formatPrice(min, options);
  }
  return `${formatPrice(min, options)} – ${formatPrice(max, options)}`;
};