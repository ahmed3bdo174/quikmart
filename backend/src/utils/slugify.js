// Converts a display name into a URL-safe slug: lowercase, strips diacritics,
// collapses non-alphanumerics into single dashes, and caps length at 200.
const slugify = (text) =>
  text
    .toLowerCase()
    .normalize("NFKD") // decompose accented chars into base + combining marks
    .replace(/[̀-ͯ]/g, "") // remove combining diacritical marks
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
module.exports = slugify;
