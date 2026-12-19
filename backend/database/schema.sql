CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash TEXT NOT NULL,
  phone VARCHAR(30),
  role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_id_role UNIQUE (id, role)
);
CREATE TABLE IF NOT EXISTS password_reset_codes (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  description TEXT,
  parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  sku VARCHAR(100) UNIQUE,
  description TEXT,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  has_variants BOOLEAN NOT NULL DEFAULT FALSE,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_products_stock_source
    CHECK (has_variants = FALSE OR stock_quantity = 0),
  CONSTRAINT chk_products_sku_required
    CHECK (has_variants = TRUE OR sku IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku VARCHAR(100) NOT NULL UNIQUE,
  variant_name VARCHAR(150) NOT NULL,
  price NUMERIC(12, 2) CHECK (price >= 0),
  stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_product_variants_product_id_id UNIQUE (product_id, id),
  CONSTRAINT uq_product_variant_name UNIQUE (product_id, variant_name)
);
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_reviews_user_product UNIQUE (user_id, product_id)
);
CREATE TABLE IF NOT EXISTS carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id UUID,
  quantity INT NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_cart_items_cart_product_variant
    UNIQUE NULLS NOT DISTINCT (cart_id, product_id, variant_id),
  CONSTRAINT fk_cart_items_product_variant FOREIGN KEY (product_id, variant_id)
    REFERENCES product_variants(product_id, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(40) NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status VARCHAR(25) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped',
                      'delivered', 'cancelled', 'returned', 'refunded')),
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
  discount_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_total >= 0),
  shipping_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  shipping_address TEXT NOT NULL,
  shipping_phone VARCHAR(30) NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_orders_total_math
    CHECK (total_amount = ROUND(subtotal - discount_total + shipping_fee, 2)),
  CONSTRAINT chk_orders_non_negative_net CHECK ((subtotal - discount_total) >= 0),
  CONSTRAINT uq_orders_id_user UNIQUE (id, user_id)
);
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('cod', 'online')),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  provider VARCHAR(50),
  transaction_ref VARCHAR(150),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_payment_paid_at
    CHECK ((payment_status = 'paid' AND paid_at IS NOT NULL)
        OR (payment_status <> 'paid' AND paid_at IS NULL))
);
CREATE TABLE IF NOT EXISTS shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  carrier_name VARCHAR(100),
  tracking_number VARCHAR(120) UNIQUE,
  status VARCHAR(25) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'picked_up', 'in_transit',
                      'out_for_delivery', 'delivered', 'returned')),
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_shipments_dates
    CHECK (delivered_at IS NULL OR shipped_at IS NULL OR delivered_at >= shipped_at)
);
CREATE TABLE IF NOT EXISTS product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id UUID,
  image_url TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_product_images_product_variant FOREIGN KEY (product_id, variant_id)
    REFERENCES product_variants(product_id, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(50) NOT NULL,
  address_line TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS wishlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_wishlist_user_product_variant
    UNIQUE NULLS NOT DISTINCT (user_id, product_id, variant_id),
  CONSTRAINT fk_wishlist_items_product_variant FOREIGN KEY (product_id, variant_id)
    REFERENCES product_variants(product_id, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_title_snapshot VARCHAR(200) NOT NULL,
  variant_id UUID,
  sku_snapshot VARCHAR(100),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  quantity INT NOT NULL CHECK (quantity > 0),
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0),
  CONSTRAINT fk_order_items_product_variant FOREIGN KEY (product_id, variant_id)
    REFERENCES product_variants(product_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_order_items_total_math
    CHECK (line_total = ROUND(unit_price * quantity, 2))
);
CREATE TABLE IF NOT EXISTS coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('fixed', 'percentage')),
  discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount NUMERIC(12, 2) CHECK (max_discount > 0),
  usage_limit INT CHECK (usage_limit > 0),
  per_user_limit INT CHECK (per_user_limit > 0),
  used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_coupons_percentage_max_100
    CHECK (discount_type <> 'percentage' OR discount_value <= 100),
  CONSTRAINT chk_coupons_valid_dates
    CHECK (expires_at IS NULL OR starts_at IS NULL OR expires_at > starts_at),
  CONSTRAINT chk_coupons_used_within_limit
    CHECK (usage_limit IS NULL OR used_count <= usage_limit)
);
CREATE TABLE IF NOT EXISTS coupon_usages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL UNIQUE,
  discount_amount NUMERIC(12, 2) NOT NULL CHECK (discount_amount >= 0),
  used_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_coupon_usages_order_user FOREIGN KEY (order_id, user_id)
    REFERENCES orders(id, user_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(80) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS admin_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_role VARCHAR(20) NOT NULL DEFAULT 'admin' CHECK (user_role = 'admin'),
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  can_grant BOOLEAN NOT NULL DEFAULT FALSE,
  granted_by UUID,
  granter_can_grant BOOLEAN,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_admin_permissions_user_permission UNIQUE (user_id, permission_id),
  CONSTRAINT uq_admin_permissions_grant_key UNIQUE (user_id, permission_id, can_grant),
  CONSTRAINT fk_admin_permissions_user_admin FOREIGN KEY (user_id, user_role)
    REFERENCES users(id, role) ON DELETE CASCADE,
  CONSTRAINT fk_admin_permissions_granter FOREIGN KEY (granted_by, permission_id, granter_can_grant)
    REFERENCES admin_permissions (user_id, permission_id, can_grant) ON DELETE CASCADE,
  CONSTRAINT chk_admin_permissions_granter_flag
    CHECK (granter_can_grant IS NULL OR granter_can_grant = TRUE),
  CONSTRAINT chk_admin_permissions_granter_pair
    CHECK ((granted_by IS NULL) = (granter_can_grant IS NULL)),
  CONSTRAINT chk_admin_permissions_no_self_grant
    CHECK (granted_by IS NULL OR granted_by <> user_id)
);
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key VARCHAR(100) NOT NULL,
  request_method VARCHAR(10) NOT NULL,
  request_path VARCHAR(255) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'completed')),
  response_status SMALLINT,
  response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT uq_idempotency_user_key UNIQUE (user_id, idempotency_key),
  CONSTRAINT chk_idempotency_completed CHECK (status <> 'completed' OR (response_status IS NOT NULL AND response_body IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS site_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_type VARCHAR(30) NOT NULL
    CHECK (image_type IN ('category_icon', 'feature_icon', 'hero_banner', 'promo_panel')),
  title VARCHAR(150) NOT NULL,
  subtitle VARCHAR(255),
  image_url TEXT NOT NULL,
  alt_text VARCHAR(255),
  link_url TEXT,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  coupon_id UUID REFERENCES coupons(id) ON DELETE SET NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_site_images_category_icon_needs_category
    CHECK (image_type <> 'category_icon' OR category_id IS NOT NULL),
  CONSTRAINT chk_site_images_valid_dates
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
-- Store configuration settings (shipping fees, COD fees, etc.)
CREATE TABLE IF NOT EXISTS settings (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_addresses_one_default_per_user ON addresses (user_id) WHERE is_default = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_primary ON product_images (product_id, variant_id) NULLS NOT DISTINCT WHERE is_primary = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_one_paid_per_order ON payments (order_id) WHERE payment_status = 'paid';
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_provider_txn ON payments (provider, transaction_ref) WHERE transaction_ref IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (lower(email));
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (payment_status);
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories (parent_id);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_active_category ON products (is_active, category_id);
CREATE INDEX IF NOT EXISTS idx_products_attributes_gin ON products USING GIN (attributes);
CREATE INDEX IF NOT EXISTS idx_products_title_trgm ON products USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_product_variants_attributes_gin ON product_variants USING GIN (attributes);
CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images (product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_variant_id ON product_images (variant_id);
CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON reviews (product_id);
CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON addresses (user_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_product_id ON cart_items (product_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_variant_id ON cart_items (variant_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_items_product_id ON wishlist_items (product_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_items_variant_id ON wishlist_items (variant_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_order_items_variant_id ON order_items (variant_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments (status);
CREATE INDEX IF NOT EXISTS idx_coupons_active_dates ON coupons (is_active, starts_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon_user ON coupon_usages (coupon_id, user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_user_id ON coupon_usages (user_id);
CREATE INDEX IF NOT EXISTS idx_admin_permissions_permission_id ON admin_permissions (permission_id);
CREATE INDEX IF NOT EXISTS idx_admin_permissions_granted_by ON admin_permissions (granted_by);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at ON idempotency_keys (expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_site_images_one_icon_per_category ON site_images (category_id) WHERE image_type = 'category_icon';
CREATE INDEX IF NOT EXISTS idx_site_images_type_active_sort ON site_images (image_type, is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_site_images_category_id ON site_images (category_id);
CREATE INDEX IF NOT EXISTS idx_site_images_coupon_id ON site_images (coupon_id);

-- Performance indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_products_category_active ON products (category_id, is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_price ON products (price);
CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_active ON product_variants (product_id, is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_reviews_product_rating ON reviews (product_id, rating);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON cart_items (cart_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_created_at ON cart_items (created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders (status, created_at DESC) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_payments_order_status ON payments (order_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_payments_provider_ref ON payments (provider, transaction_ref);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));
CREATE INDEX IF NOT EXISTS idx_users_active ON users (is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_addresses_user_default ON addresses (user_id, is_default) WHERE is_default = TRUE;
CREATE INDEX IF NOT EXISTS idx_wishlist_user_created ON wishlist_items (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_order_id ON shipments (order_id);
CREATE INDEX IF NOT EXISTS idx_shipments_tracking ON shipments (tracking_number) WHERE tracking_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons (code) WHERE is_active = TRUE;