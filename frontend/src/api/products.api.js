// Product catalog + admin product-management endpoints.
import { api, pick, unwrap, noContent, cleanParams } from "./client";
// Image uploads get a longer timeout than the default 30s
const UPLOAD_TIMEOUT_MS = 120000;

// ---- API contract adapters -------------------------------------------------
// The backend serializes products as { title, imageUrl, minPrice/maxPrice,
// rating.{average,count}, stockQuantity, variants[].variantName } while UI
// components consume { name, price, stock, ratingAvg/ratingCount,
// variants[].name/stock }. These helpers add the UI-facing aliases on read
// and translate field names on write, so callers see one consistent shape.
const normalizeVariant = (v) =>
  v && typeof v === "object"
    ? { ...v, name: v.name ?? v.variantName, stock: v.stock ?? v.stockQuantity }
    : v;

const normalizeProduct = (p) => {
  if (!p || typeof p !== "object") return p;
  const rating = p.rating ?? {};
  const images = Array.isArray(p.images) ? p.images : undefined;
  // Single-price products expose `price`; variant products rely on the
  // minPrice/maxPrice range instead (undefined price => range display)
  const price =
    p.price ??
    (p.minPrice != null && p.minPrice === p.maxPrice ? p.minPrice : undefined);
  const stock =
    p.stock ??
    p.stockQuantity ??
    (p.inStock === false ? 0 : p.inStock === true ? 1 : undefined);
  return {
    ...p,
    name: p.name ?? p.title,
    price,
    stock,
    image: p.image ?? p.imageUrl ?? images?.[0]?.url,
    inStock: p.inStock ?? (stock != null ? stock > 0 : undefined),
    ratingAvg: p.ratingAvg ?? rating.average,
    ratingCount: p.ratingCount ?? rating.count,
    variants: Array.isArray(p.variants) ? p.variants.map(normalizeVariant) : p.variants,
    images,
  };
};

// Write path: UI payloads use name/stock; the API expects title/stockQuantity.
// Unknown keys (shortDescription, comparePrice) are dropped by the backend's
// zod schema, so they are simply not forwarded.
const toBackendProductPayload = (payload = {}) => {
  const out = { ...payload };
  // Translate UI field names to the API contract
  if (out.name !== undefined) out.title = out.name;
  if (out.stock !== undefined) out.stockQuantity = out.stock;
  // shortDescription/comparePrice have no backend columns — drop them
  delete out.name;
  delete out.stock;
  delete out.shortDescription;
  delete out.comparePrice;
  return out;
};

const toBackendVariantPayload = (payload = {}) => {
  const out = { ...payload };
  if (out.name !== undefined) out.variantName = out.name;
  if (out.stock !== undefined) out.stockQuantity = out.stock;
  delete out.name;
  delete out.stock;
  return out;
};

export const productsApi = {
  // Public catalog listing; returns the full { products, pagination } payload
  list: (params, options) =>
    api
      .get("/products", { params: cleanParams(params), ...options })
      .then((data) => {
        const body = unwrap(data);
        if (Array.isArray(body?.products)) {
          body.products = body.products.map(normalizeProduct);
        }
        return body;
      }),
  // Public product detail by slug (includes variants, images, reviews)
  getBySlug: (slug, params, options) =>
    api
      .get(`/products/${encodeURIComponent(slug)}`, {
        params: cleanParams(params),
        ...options,
      })
      .then((data) => normalizeProduct(pick("product")(data))),
  // ---- Admin product management (all return the updated product) ----
  create: (payload) =>
    api.post("/products", toBackendProductPayload(payload)).then((data) =>
      normalizeProduct(pick("product")(data))
    ),
  update: (id, payload) =>
    api
      .patch(`/products/${id}`, toBackendProductPayload(payload))
      .then((data) => normalizeProduct(pick("product")(data))),
  remove: (id) => api.delete(`/products/${id}`).then(noContent),
  addVariant: (productId, payload) =>
    api
      .post(`/products/${productId}/variants`, toBackendVariantPayload(payload))
      .then((data) => normalizeProduct(pick("product")(data))),
  updateVariant: (productId, variantId, payload) =>
    api
      .patch(
        `/products/${productId}/variants/${variantId}`,
        toBackendVariantPayload(payload)
      )
      .then((data) => normalizeProduct(pick("product")(data))),
  removeVariant: (productId, variantId) =>
    api
      .delete(`/products/${productId}/variants/${variantId}`)
      .then(pick("product")),
  // Multipart upload: appends each File under "images"; optional variantId
  // attaches the images to a specific variant
  addImages: (productId, files, { variantId } = {}) => {
    const form = new FormData();
    for (const file of files) form.append("images", file);
    if (variantId) form.append("variantId", variantId);
    return api
      .post(`/products/${productId}/images`, form, {
        timeout: UPLOAD_TIMEOUT_MS,
      })
      .then(pick("images"));
  },
  setPrimaryImage: (productId, imageId) =>
    api
      .patch(`/products/${productId}/images/${imageId}/primary`)
      .then((data) => normalizeProduct(pick("product")(data))),
  removeImage: (productId, imageId) =>
    api
      .delete(`/products/${productId}/images/${imageId}`)
      .then((data) => normalizeProduct(pick("product")(data))),
};