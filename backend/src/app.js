// Express application factory: security headers, CORS, body parsing,
// CSRF protection, static uploads, rate limiting, and API route mounting.
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const env = require("./config/env");
const requestId = require("./middlewares/requestid.middleware");
const { csrfGuard } = require("./middlewares/csrf.middleware");
const { apiLimiter } = require("./middlewares/ratelimiter.middleware");
const { notFound, errorHandler } = require("./middlewares/error.middleware");
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.trustProxy);
app.use(requestId);
// Liveness/readiness probes are mounted before helmet so they stay cheap
app.use(require("./modules/health/health.routes"));
// Crawlers must not index JSON API responses
app.use("/api", (req, res, next) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      if (!origin) return callback(null, true);
      
      // Check if origin matches any configured pattern
      const isAllowed = env.clientOrigins.some((pattern) => {
        if (pattern === origin) return true;
        // Support wildcards like https://*.trycloudflare.com
        if (pattern.includes("*")) {
          const regex = new RegExp(
            "^" + pattern.replace(/\./g, "\\.").replace(/\*/g, "[^/]+").replace(/\?/g, ".") + "$"
          );
          return regex.test(origin);
        }
        return false;
      });
      
      callback(null, isAllowed);
    },
    credentials: true,
    exposedHeaders: ["X-Request-Id", "Idempotent-Replayed", "Retry-After"],
  })
);
app.use(
  express.json({
    limit: "200kb",
    // Keep the raw body buffer so webhook signature verification can hash it
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(cookieParser());
app.use(csrfGuard);
// Uploaded product images are served publicly with long-lived caching
app.use(
  "/uploads",
  express.static(path.resolve(process.cwd(), "uploads"), {
    maxAge: "7d",
    immutable: true,
  })
);
// Global rate limit applies to every /api route
app.use("/api", apiLimiter);
app.use("/api/auth", require("./modules/auth/auth.routes"));
app.use("/api/addresses", require("./modules/addresses/addresses.routes"));
app.use("/api/cart", require("./modules/cart/cart.routes"));
app.use("/api/categories", require("./modules/categories/categories.routes"));
app.use("/api/coupons", require("./modules/coupons/coupons.routes"));
app.use("/api/products", require("./modules/products/products.routes"));
app.use("/api/orders", require("./modules/orders/orders.routes"));
app.use("/api/payments", require("./modules/payments/payments.routes"));
app.use("/api/shipments", require("./modules/shipments/shipments.routes"));
app.use("/api/wishlist", require("./modules/wishlist/wishlist.routes"));
app.use("/api/users", require("./modules/users/users.routes"));
app.use("/api/admin", require("./modules/admin/admin.routes"));
app.use("/api", require("./modules/reviews/reviews.routes"));
app.use("/api/site-images", require("./modules/siteImages/siteImages.routes"));
app.use("/api/support", require("./modules/support/support.routes"));
app.use("/api/settings", require("./modules/settings/settings.routes"));
// SEO endpoints (robots.txt, sitemap.xml) live at the root, not under /api
app.use(require("./modules/seo/seo.routes"));
// 404 handler and centralized error handler must be last
app.use(notFound);
app.use(errorHandler);
module.exports = app;