// App-wide constants shared across the frontend. Values mirror backend
// enums (order/shipment/payment statuses) — keep them in sync with
// backend/database/schema.sql and the backend validation schemas.
export const CURRENCY = import.meta.env.VITE_CURRENCY ?? "EGP";
export const LOCALE = import.meta.env.VITE_LOCALE ?? "en-EG";
// React Query cache keys for auth state
export const AUTH_QUERY_KEY = ["auth", "me"];
export const PERMISSIONS_QUERY_KEY = ["auth", "permissions"];
export const ROLES = Object.freeze({
  CUSTOMER: "customer",
  ADMIN: "admin",
});
// Permission codes granted to admin users (must match backend permissions table)
export const PERMISSIONS = Object.freeze({
  PRODUCTS_MANAGE: "products.manage",
  ORDERS_MANAGE: "orders.manage",
  COUPONS_MANAGE: "coupons.manage",
  USERS_MANAGE: "users.manage",
  REVIEWS_MODERATE: "reviews.moderate",
});
// Client-side mirrors of backend limits — used for early validation UX only;
// the backend remains the source of truth
export const LIMITS = Object.freeze({
  MAX_QUANTITY_PER_ITEM: 99,
  MAX_ADDRESSES: 10,
  MAX_WISHLIST_ITEMS: 200,
  MAX_IMAGES_PER_UPLOAD: 10,
  MAX_IMAGE_SIZE_BYTES: 5 * 1024 * 1024,
  ALLOWED_IMAGE_TYPES: ["image/jpeg", "image/png", "image/webp"],
});
// Default page sizes for paginated lists
export const PAGE_SIZES = Object.freeze({
  PRODUCTS: 24,
  ORDERS: 20,
  REVIEWS: 10,
  ADMIN_TABLE: 20,
});
// Sort dropdown options for the product listing (values map to API params)
export const PRODUCT_SORT_OPTIONS = Object.freeze([
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
]);
// Order status -> display label + badge variant
export const ORDER_STATUS_META = Object.freeze({
  pending: { label: "Pending", variant: "secondary" },
  confirmed: { label: "Confirmed", variant: "default" },
  processing: { label: "Processing", variant: "default" },
  shipped: { label: "Shipped", variant: "default" },
  delivered: { label: "Delivered", variant: "default" },
  cancelled: { label: "Cancelled", variant: "destructive" },
  returned: { label: "Returned", variant: "outline" },
  refunded: { label: "Refunded", variant: "outline" },
});
export const ORDER_STATUSES = Object.freeze(Object.keys(ORDER_STATUS_META));
// Allowed admin order-status transitions (mirrors backend orders.service)
export const ORDER_STATUS_TRANSITIONS = Object.freeze({
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["returned"],
  returned: ["refunded"],
  cancelled: ["refunded"],
  refunded: [],
});
// Statuses from which a customer may still cancel their own order
export const CUSTOMER_CANCELLABLE_STATUSES = Object.freeze([
  "pending",
  "confirmed",
]);
// Shipment status -> display label + badge variant
export const SHIPMENT_STATUS_META = Object.freeze({
  pending: { label: "Pending", variant: "secondary" },
  picked_up: { label: "Picked up", variant: "default" },
  in_transit: { label: "In transit", variant: "default" },
  out_for_delivery: { label: "Out for delivery", variant: "default" },
  delivered: { label: "Delivered", variant: "default" },
  returned: { label: "Returned", variant: "outline" },
});
export const SHIPMENT_STATUSES = Object.freeze(
  Object.keys(SHIPMENT_STATUS_META)
);
// Allowed shipment status transitions (mirrors backend shipments.service)
export const SHIPMENT_STATUS_TRANSITIONS = Object.freeze({
  pending: ["picked_up"],
  picked_up: ["in_transit", "returned"],
  in_transit: ["out_for_delivery", "delivered", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: [],
  returned: [],
});
// Checkout payment method display labels
export const PAYMENT_METHOD_LABELS = Object.freeze({
  cod: "Cash on delivery",
  online: "Online payment",
});
// Payment status -> display label + badge variant
export const PAYMENT_STATUS_META = Object.freeze({
  pending: { label: "Pending", variant: "secondary" },
  paid: { label: "Paid", variant: "default" },
  failed: { label: "Failed", variant: "destructive" },
  refunded: { label: "Refunded", variant: "outline" },
});