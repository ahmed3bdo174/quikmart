// SEO endpoints served at the site root: robots.txt and a dynamic
// sitemap.xml generated from the database (active categories and
// products). Mounted outside /api so crawlers can fetch them directly.
const express = require("express");
const env = require("../../config/env");
const { pool } = require("../../config/db");

const router = express.Router();

// Minimal XML escaping for values interpolated into sitemap.xml
const escapeXml = (value) =>
  String(value).replace(/[<>&'"]/g, (ch) => {
    switch (ch) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      default:
        return "&quot;";
    }
  });

// Static storefront routes that always exist regardless of DB content
const STATIC_PATHS = [
  { path: "/", priority: "1.0", changefreq: "daily" },
  { path: "/products", priority: "0.9", changefreq: "daily" },
  { path: "/login", priority: "0.3", changefreq: "monthly" },
  { path: "/register", priority: "0.3", changefreq: "monthly" },
];

// GET /robots.txt — allow crawling the storefront, keep crawlers out of
// the admin panel and JSON API. Private customer pages are excluded via
// noindex meta tags instead, so crawlers can still see those directives.
router.get("/robots.txt", (req, res) => {
  res.type("text/plain");
  res.send(
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /admin",
      "Disallow: /api/",
      "",
      `Sitemap: ${env.siteUrl}/sitemap.xml`,
      "",
    ].join("\n")
  );
});

// GET /sitemap.xml — URL set for search engines. DB-backed entries are
// wrapped in try/catch so the sitemap degrades to static routes if the
// database is unreachable rather than failing the whole response.
router.get("/sitemap.xml", async (req, res) => {
  const urls = STATIC_PATHS.map(
    ({ path, priority, changefreq }) =>
      `  <url><loc>${escapeXml(env.siteUrl + path)}</loc><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`
  );

  try {
    // Active categories map to /categories/:slug listing pages
    const { rows: categories } = await pool.query(
      `SELECT slug FROM categories WHERE is_active = TRUE ORDER BY slug`
    );
    for (const { slug } of categories) {
      urls.push(
        `  <url><loc>${escapeXml(`${env.siteUrl}/categories/${slug}`)}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`
      );
    }

    // Active products map to /products/:slug detail pages; updated_at
    // becomes <lastmod> so crawlers know when to re-fetch
    const { rows: products } = await pool.query(
      `SELECT slug, updated_at FROM products WHERE is_active = TRUE ORDER BY updated_at DESC`
    );
    for (const { slug, updated_at } of products) {
      const lastmod = updated_at
        ? `<lastmod>${new Date(updated_at).toISOString().slice(0, 10)}</lastmod>`
        : "";
      urls.push(
        `  <url><loc>${escapeXml(`${env.siteUrl}/products/${slug}`)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.7</priority></url>`
      );
    }
  } catch (err) {
    // Sitemap still serves static routes; log so the degradation is visible
    console.error("sitemap.xml DB query failed:", err.message);
  }

  res.type("application/xml");
  res.send(
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls.join("\n") +
      `\n</urlset>\n`
  );
});

module.exports = router;
