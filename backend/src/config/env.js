// Loads and validates all environment variables with zod.
// Exits the process if required values are missing or malformed.
const path = require("path");
const dotenv = require("dotenv");
const { z } = require("zod");
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
// Hosted platforms (Render, etc.) provide a single DATABASE_URL instead of
// discrete DB_* vars — expand it into the vars the schema below expects.
// Explicit DB_* vars always win when both are set.
if (process.env.DATABASE_URL && !process.env.DB_HOST) {
  try {
    const u = new URL(process.env.DATABASE_URL);
    process.env.DB_HOST = u.hostname;
    process.env.DB_PORT = u.port || "5432";
    process.env.DB_NAME = decodeURIComponent(u.pathname.replace(/^\//, ""));
    process.env.DB_USER = decodeURIComponent(u.username);
    process.env.DB_PASSWORD = decodeURIComponent(u.password);
    const sslMode = u.searchParams.get("sslmode");
    if (sslMode && sslMode !== "disable") process.env.DB_SSL = "true";
  } catch {
    // Malformed URL — leave vars untouched; schema validation reports it
  }
}
// Coerce "true"/"false" strings from .env into booleans
const boolString = z
  .enum(["true", "false"])
  .default("false")
  .transform((val) => val === "true");
const boolTrue = z
  .enum(["true", "false"])
  .default("true")
  .transform((val) => val === "true");
const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    TRUST_PROXY: z.coerce.number().int().min(0).default(1),
    DB_HOST: z.string().trim().min(1, "DB_HOST is required"),
    DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
    DB_NAME: z.string().trim().min(1, "DB_NAME is required"),
    DB_USER: z.string().trim().min(1, "DB_USER is required"),
    DB_PASSWORD: z.string().default(""),
    DB_SSL: boolString,
    DB_SSL_CA: z.string().optional().default(""),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(200).default(20),
    DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(0).default(10000),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
    JWT_EXPIRES_IN: z.string().trim().min(1).default("7d"),
    COOKIE_NAME: z.string().trim().min(1).default("access_token"),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    COOKIE_DOMAIN: z.string().trim().optional().default(""),
    CLIENT_ORIGINS: z.string().trim().optional().default(""),
    // Public origin of the storefront; used to build absolute URLs in
    // robots.txt and sitemap.xml (e.g. https://shop.example.com)
    SITE_URL: z.string().url().optional().default("http://localhost:5173"),
    ADMIN_WHITELIST_IPS: z.string().trim().optional().default(""),
    PAYMENT_WEBHOOK_IPS: z.string().trim().optional().default(""),
    SMTP_HOST: z.string().trim().optional().default(""),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional().default(587),
    SMTP_SECURE: boolString,
    SMTP_USER: z.string().trim().optional().default(""),
    SMTP_PASS: z.string().optional().default(""),
    MAIL_FROM: z.string().trim().optional().default("no-reply@example.com"),
    SHIPPING_FEE: z.coerce.number().min(0).default(50),
    FREE_SHIPPING_THRESHOLD: z.coerce.number().min(0).default(500),
    ORDER_PAYMENT_TIMEOUT_MINUTES: z.coerce.number().int().min(1).default(30),
    JOBS_ENABLED: boolTrue,
    PAYMENT_PROVIDER: z.string().trim().optional().default("mock"),
    PAYMENT_API_KEY: z.string().optional().default(""),
    PAYMENT_WEBHOOK_SECRET: z.string().optional().default(""),
    HTTPS_KEY_PATH: z.string().trim().optional().default(""),
    HTTPS_CERT_PATH: z.string().trim().optional().default(""),
    HTTPS_CA_PATH: z.string().trim().optional().default(""),
    // Set true when a platform/proxy terminates TLS in front of the app
    // (Render, Vercel, nginx). Skips the production requirement for local
    // certificate files — the app then serves plain HTTP internally.
    TLS_TERMINATED_EXTERNALLY: boolString,
  })
  .superRefine((val, ctx) => {
    // Stricter requirements apply only in production
    if (val.NODE_ENV !== "production") return;
    const require = (key, message) => {
      if (!val[key]) {
        ctx.addIssue({ code: "custom", path: [key], message });
      }
    };
    require("SMTP_HOST", "SMTP_HOST is required in production");
    require("CLIENT_ORIGINS", "CLIENT_ORIGINS is required in production");
    if (val.HTTPS_KEY_PATH && !val.HTTPS_CERT_PATH) {
      ctx.addIssue({
        code: "custom",
        path: ["HTTPS_CERT_PATH"],
        message: "HTTPS_CERT_PATH is required when HTTPS_KEY_PATH is set",
      });
    }
    if (val.HTTPS_CERT_PATH && !val.HTTPS_KEY_PATH) {
      ctx.addIssue({
        code: "custom",
        path: ["HTTPS_KEY_PATH"],
        message: "HTTPS_KEY_PATH is required when HTTPS_CERT_PATH is set",
      });
    }
    if (
      val.NODE_ENV === "production" &&
      !val.HTTPS_KEY_PATH &&
      !val.TLS_TERMINATED_EXTERNALLY
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["HTTPS_KEY_PATH"],
        message: "HTTPS_KEY_PATH and HTTPS_CERT_PATH are required in production",
      });
    }
    if (val.PAYMENT_PROVIDER !== "mock") {
      require(
        "PAYMENT_API_KEY",
        "PAYMENT_API_KEY is required when PAYMENT_PROVIDER is not mock"
      );
      require(
        "PAYMENT_WEBHOOK_SECRET",
        "PAYMENT_WEBHOOK_SECRET is required when PAYMENT_PROVIDER is not mock"
      );
    } else {
      ctx.addIssue({
        code: "custom",
        path: ["PAYMENT_PROVIDER"],
        message: "PAYMENT_PROVIDER cannot be mock in production",
      });
    }
  });
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables in .env:");
  for (const issue of parsed.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}
const raw = parsed.data;
// Comma-separated env values (IP allowlists, origins) become arrays
const parseCsv = (csv) =>
  csv
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
const env = Object.freeze({
  nodeEnv: raw.NODE_ENV,
  isProduction: raw.NODE_ENV === "production",
  port: raw.PORT,
  trustProxy: raw.TRUST_PROXY,
  tlsTerminatedExternally: raw.TLS_TERMINATED_EXTERNALLY,
  db: Object.freeze({
    host: raw.DB_HOST,
    port: raw.DB_PORT,
    name: raw.DB_NAME,
    user: raw.DB_USER,
    password: raw.DB_PASSWORD,
    ssl: raw.DB_SSL,
    // DB_SSL_CA may contain literal \n sequences from env files; restore real newlines
    sslCa: raw.DB_SSL_CA.replace(/\\n/g, "\n"),
    poolMax: raw.DB_POOL_MAX,
    statementTimeoutMs: raw.DB_STATEMENT_TIMEOUT_MS,
  }),
  jwt: Object.freeze({
    secret: raw.JWT_SECRET,
    expiresIn: raw.JWT_EXPIRES_IN,
  }),
  clientOrigins: parseCsv(raw.CLIENT_ORIGINS),
  // Normalized once (no trailing slash) so URL joins stay clean
  siteUrl: raw.SITE_URL.replace(/\/+$/, ""),
  cookie: Object.freeze({
    name: raw.COOKIE_NAME,
    sameSite: raw.COOKIE_SAME_SITE,
    domain: raw.COOKIE_DOMAIN || undefined,
    // Secure cookies are mandatory in production or when SameSite=None
    secure: raw.NODE_ENV === "production" || raw.COOKIE_SAME_SITE === "none",
  }),
  jobs: Object.freeze({
    enabled: raw.JOBS_ENABLED,
    orderPaymentTimeoutMinutes: raw.ORDER_PAYMENT_TIMEOUT_MINUTES,
  }),
  shipping: Object.freeze({
    fee: raw.SHIPPING_FEE,
    freeThreshold: raw.FREE_SHIPPING_THRESHOLD,
  }),
  security: Object.freeze({
    adminWhitelistIps: parseCsv(raw.ADMIN_WHITELIST_IPS),
    paymentWebhookIps: parseCsv(raw.PAYMENT_WEBHOOK_IPS),
  }),
  smtp: Object.freeze({
    host: raw.SMTP_HOST,
    port: raw.SMTP_PORT,
    secure: raw.SMTP_SECURE,
    user: raw.SMTP_USER,
    pass: raw.SMTP_PASS,
    from: raw.MAIL_FROM,
  }),
  https: Object.freeze({
    keyPath: raw.HTTPS_KEY_PATH || undefined,
    certPath: raw.HTTPS_CERT_PATH || undefined,
    caPath: raw.HTTPS_CA_PATH || undefined,
  }),
  payment: Object.freeze({
    provider: raw.PAYMENT_PROVIDER,
    apiKey: raw.PAYMENT_API_KEY,
    webhookSecret: raw.PAYMENT_WEBHOOK_SECRET,
    stripeApiVersion: "2024-12-18.acacia",
  }),
});
if (env.security.adminWhitelistIps.length === 0) {
  console.warn("ADMIN_WHITELIST_IPS is empty; all admin routes will be blocked.");
}
module.exports = env;