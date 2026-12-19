-- Demo data for the shop (development only).
-- Requires schema.sql. Safe to run more than once. Run with:
--   psql -v ON_ERROR_STOP=1 -d shop -f seed.sql
-- All demo accounts use the password: Password@123
-- Never run this file against a production database.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE FUNCTION pg_temp.uid(text) RETURNS uuid
LANGUAGE sql IMMUTABLE AS $$ SELECT md5($1)::uuid $$;

-- Base permissions. Create the first admin locally with `npm run admin:setup`.
INSERT INTO permissions (code, description) VALUES
  ('products.manage',  'Manage products, categories and variants'),
  ('orders.manage',    'Manage orders, shipments and payments'),
  ('coupons.manage',   'Manage coupons'),
  ('users.manage',     'Manage users'),
  ('reviews.moderate', 'Moderate and delete reviews')
ON CONFLICT (code) DO NOTHING;
-- Seed default settings
INSERT INTO settings (key, value) VALUES
  ('shipping_fee', '50'),
  ('free_shipping_threshold', '500'),
  ('cod_fee', '0')
ON CONFLICT (key) DO NOTHING;
CREATE TEMP TABLE seed_pw ON COMMIT DROP AS
SELECT crypt('Password@123', gen_salt('bf', 10)) AS hash;

-- Users
CREATE TEMP TABLE seed_users (
  full_name text, email text, phone text, role text, active boolean, joined_days_ago int
) ON COMMIT DROP;

INSERT INTO seed_users VALUES
  ('Ahmed Hassan', 'ahmed.hassan@example.com', '01000000001', 'customer', true, 120),
  ('Mona Ibrahim', 'mona.ibrahim@example.com', '01000000002', 'customer', true, 110),
  ('Karim Mostafa', 'karim.mostafa@example.com', '01000000003', 'customer', true, 100),
  ('Nour El-Sayed', 'nour.elsayed@example.com', '01000000004', 'customer', true, 90),
  ('Youssef Adel', 'youssef.adel@example.com', '01000000005', 'customer', true, 80),
  ('Salma Farouk', 'salma.farouk@example.com', '01000000006', 'customer', true, 70),
  ('Omar Khaled', 'omar.khaled@example.com', '01000000007', 'customer', true, 60),
  ('Hana Mahmoud', 'hana.mahmoud@example.com', '01000000008', 'customer', true, 55),
  ('Tarek Nabil', 'tarek.nabil@example.com', '01000000009', 'customer', true, 50),
  ('Dina Samir', 'dina.samir@example.com', NULL, 'customer', true, 45),
  ('Ghost User', 'inactive.user@example.com', '01000000011', 'customer', false, 200),
  ('Sara Support', 'sara.support@example.com', '01000000021', 'customer', true, 150),
  ('Omar Merchandiser', 'omar.merch@example.com', '01000000022', 'customer', true, 150),
  ('Youssef Intern', 'youssef.intern@example.com', '01000000023', 'customer', true, 30);

INSERT INTO users (id, full_name, email, password_hash, phone, role, is_active, created_at, updated_at)
SELECT pg_temp.uid('user:' || email), full_name, email, (SELECT hash FROM seed_pw), phone, role, active,
       CURRENT_TIMESTAMP - make_interval(days => joined_days_ago),
       CURRENT_TIMESTAMP - make_interval(days => joined_days_ago)
FROM seed_users
ON CONFLICT DO NOTHING;

INSERT INTO carts (id, user_id, created_at, updated_at)
SELECT pg_temp.uid('cart:' || email), pg_temp.uid('user:' || email),
       CURRENT_TIMESTAMP - make_interval(days => joined_days_ago), CURRENT_TIMESTAMP
FROM seed_users
WHERE role = 'customer'
ON CONFLICT DO NOTHING;

-- Addresses
CREATE TEMP TABLE seed_addresses (
  email text, title text, address_line text, city text, country text, postal_code text, is_default boolean
) ON COMMIT DROP;

INSERT INTO seed_addresses VALUES
  ('ahmed.hassan@example.com', 'Home', '12 Tahrir Street, Dokki', 'Cairo', 'Egypt', '12311', true),
  ('ahmed.hassan@example.com', 'Work', '5 Smart Village Road', 'Giza', 'Egypt', NULL, false),
  ('mona.ibrahim@example.com', 'Home', '34 Corniche Road, Smouha', 'Alexandria', 'Egypt', '21615', true),
  ('karim.mostafa@example.com', 'Home', '8 El Gomhoria Street', 'Mansoura', 'Egypt', '35511', true),
  ('nour.elsayed@example.com', 'Home', '21 Road 9, Maadi', 'Cairo', 'Egypt', '11431', true),
  ('youssef.adel@example.com', 'Home', '7 Pyramids Gardens', 'Giza', 'Egypt', '12556', true),
  ('salma.farouk@example.com', 'Home', '15 El Geish Street', 'Tanta', 'Egypt', '31511', true),
  ('omar.khaled@example.com', 'Home', '3 Mostafa El-Nahas Street, Nasr City', 'Cairo', 'Egypt', '11765', true),
  ('hana.mahmoud@example.com', 'Home', '9 Stanley Bridge Road', 'Alexandria', 'Egypt', NULL, true),
  ('tarek.nabil@example.com', 'Home', '17 6th of October Axis', 'Giza', 'Egypt', '12585', true),
  ('dina.samir@example.com', 'Home', '2 Brazil Street, Zamalek', 'Cairo', 'Egypt', '11211', true);

INSERT INTO addresses (id, user_id, title, address_line, city, country, postal_code, is_default)
SELECT pg_temp.uid('address:' || email || ':' || title), pg_temp.uid('user:' || email),
       title, address_line, city, country, postal_code, is_default
FROM seed_addresses
ON CONFLICT DO NOTHING;

-- Categories
INSERT INTO categories (id, name, slug, description, parent_id, is_active)
SELECT pg_temp.uid('category:' || slug), name, slug, description,
       CASE WHEN parent_slug IS NULL THEN NULL ELSE pg_temp.uid('category:' || parent_slug) END, active
FROM (VALUES
  ('Electronics', 'electronics', NULL, 'Phones, laptops, audio gear and everyday gadgets.', true),
  ('Smartphones', 'smartphones', 'electronics', 'Latest smartphones with fast chargers and warranty.', true),
  ('Laptops', 'laptops', 'electronics', 'Laptops and ultrabooks for work, study and play.', true),
  ('Headphones & Audio', 'headphones-audio', 'electronics', 'Earbuds, headphones and portable speakers.', true),
  ('Fashion', 'fashion', NULL, 'Clothing and footwear for the whole family.', true),
  ('Men''s Clothing', 'mens-clothing', 'fashion', 'T-shirts, jeans, hoodies and more for men.', true),
  ('Women''s Clothing', 'womens-clothing', 'fashion', 'Dresses, shirts and everyday wear for women.', true),
  ('Shoes', 'shoes', 'fashion', 'Running shoes, sneakers and sandals.', true),
  ('Home & Kitchen', 'home-kitchen', NULL, 'Everything you need to run a modern home.', true),
  ('Kitchen Appliances', 'kitchen-appliances', 'home-kitchen', 'Air fryers, blenders and coffee machines.', true),
  ('Furniture', 'furniture', 'home-kitchen', 'Desks, chairs and storage for home and office.', true),
  ('Beauty & Personal Care', 'beauty-personal-care', NULL, 'Skincare, grooming and self-care essentials.', true),
  ('Sports & Outdoors', 'sports-outdoors', NULL, 'Fitness equipment and outdoor gear.', true),
  ('Books', 'books', NULL, 'Business, cooking, science and more.', true),
  ('Toys & Games', 'toys-games', NULL, 'Building sets and board games for all ages.', true),
  ('Seasonal Archive', 'seasonal-archive', NULL, 'Archived seasonal collections (hidden from the store).', false)
) AS c(name, slug, parent_slug, description, active)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  description = EXCLUDED.description,
  parent_id = EXCLUDED.parent_id,
  is_active = EXCLUDED.is_active;

-- Products
CREATE TEMP TABLE seed_products (
  slug text, title text, category_slug text, sku text, price numeric, stock int,
  has_variants boolean, active boolean, description text, attributes jsonb
) ON COMMIT DROP;

INSERT INTO seed_products VALUES
  ('nova-x5-smartphone', 'Nova X5 Smartphone', 'smartphones', NULL, 14999, 0, true, true, '6.7-inch AMOLED display, 50MP triple camera and a 5000mAh battery with 65W fast charging.', '{"brand":"Nova","network":"5G","warranty":"2 years"}'),
  ('aero-lite-5g', 'Aero Lite 5G Smartphone', 'smartphones', 'AERO-LITE-5G', 8999, 40, false, true, 'Slim 5G phone with a 90Hz display, 128GB storage and all-day battery life.', '{"brand":"Aero","storage":"128GB","network":"5G"}'),
  ('kora-book-14', 'Kora Book 14 Laptop', 'laptops', NULL, 24999, 0, true, true, '14-inch Full HD laptop with a quad-core processor, backlit keyboard and 10-hour battery.', '{"brand":"Kora","screen":"14 inch","weight":"1.4 kg"}'),
  ('lumina-ultrabook-13', 'Lumina Ultrabook 13', 'laptops', 'LUM-UB13', 39999, 12, false, true, 'Ultra-light 13-inch aluminium laptop with a 2.8K display and 16GB of RAM.', '{"brand":"Lumina","screen":"13 inch","ram":"16GB"}'),
  ('nova-buds-pro', 'Nova Buds Pro Wireless Earbuds', 'headphones-audio', NULL, 2499, 0, true, true, 'Active noise cancelling earbuds with 30 hours of total playtime and a wireless charging case.', '{"brand":"Nova","anc":true,"battery":"30 hours"}'),
  ('aero-over-ear', 'Aero Over-Ear Headphones', 'headphones-audio', 'AERO-OE-100', 3499, 25, false, true, 'Comfortable over-ear Bluetooth headphones with deep bass and a built-in microphone.', '{"brand":"Aero","connectivity":"Bluetooth 5.3"}'),
  ('pulse-mini-speaker', 'Pulse Mini Bluetooth Speaker', 'headphones-audio', 'PULSE-MINI', 1299, 0, false, true, 'Pocket-sized waterproof speaker with 12 hours of playtime.', '{"brand":"Pulse","waterproof":"IPX7"}'),
  ('legacy-wired-earphones', 'Legacy Wired Earphones', 'headphones-audio', 'LEG-WIRED', 149, 0, false, false, 'Discontinued wired earphones. Kept for order history.', '{"brand":"Legacy"}'),
  ('terra-classic-tee', 'Terra Classic Cotton T-Shirt', 'mens-clothing', NULL, 399, 0, true, true, 'Soft 100% combed cotton crew-neck t-shirt with a relaxed everyday fit.', '{"brand":"Terra","material":"Cotton"}'),
  ('terra-slim-jeans', 'Terra Slim Fit Jeans', 'mens-clothing', NULL, 899, 0, true, true, 'Stretch denim jeans with a slim fit and reinforced stitching.', '{"brand":"Terra","material":"Stretch denim"}'),
  ('terra-fleece-hoodie', 'Terra Fleece Hoodie', 'mens-clothing', NULL, 1099, 0, true, true, 'Warm brushed-fleece hoodie with a kangaroo pocket and adjustable hood.', '{"brand":"Terra","material":"Cotton blend"}'),
  ('luna-summer-dress', 'Luna Floral Summer Dress', 'womens-clothing', NULL, 749, 0, true, true, 'Lightweight floral midi dress with a flattering waist and breathable fabric.', '{"brand":"Luna","material":"Viscose"}'),
  ('luna-linen-shirt', 'Luna Relaxed Linen Shirt', 'womens-clothing', NULL, 599, 0, true, true, 'Relaxed-fit linen shirt that stays cool through hot summer days.', '{"brand":"Luna","material":"Linen"}'),
  ('stride-runner-x', 'Stride Runner X Running Shoes', 'shoes', NULL, 1799, 0, true, true, 'Cushioned running shoes with a breathable mesh upper and a grippy outsole.', '{"brand":"Stride","use":"Running"}'),
  ('stride-leather-slides', 'Stride Leather Slides', 'shoes', 'STR-SLIDE-01', 449, 80, false, true, 'Comfortable leather slides with a molded footbed for everyday wear.', '{"brand":"Stride","material":"Leather"}'),
  ('chefly-air-fryer', 'Chefly Digital Air Fryer 5L', 'kitchen-appliances', 'CHF-AIRFRY-5L', 2299, 35, false, true, '5-litre digital air fryer with 8 presets and a dishwasher-safe basket.', '{"brand":"Chefly","capacity":"5L","power":"1700W"}'),
  ('chefly-blender', 'Chefly Power Blender 1200W', 'kitchen-appliances', 'CHF-BLEND-1200', 1599, 50, false, true, '1200W blender with a 1.8L jug, ice-crush blades and 5 speed settings.', '{"brand":"Chefly","power":"1200W"}'),
  ('brewmate-espresso', 'BrewMate Espresso Machine', 'kitchen-appliances', 'BRM-ESP-01', 4999, 15, false, true, '15-bar espresso machine with a milk frother and removable water tank.', '{"brand":"BrewMate","pressure":"15 bar"}'),
  ('oakwell-standing-desk', 'Oakwell Electric Standing Desk', 'furniture', NULL, 6999, 0, true, true, 'Height-adjustable electric desk with memory presets and a sturdy steel frame.', '{"brand":"Oakwell","motor":"Dual motor"}'),
  ('oakwell-office-chair', 'Oakwell Ergonomic Office Chair', 'furniture', 'OAK-CHAIR-01', 3999, 20, false, true, 'Ergonomic mesh chair with lumbar support, adjustable armrests and tilt lock.', '{"brand":"Oakwell","material":"Mesh"}'),
  ('glowlab-vitc-serum', 'GlowLab Vitamin C Serum 30ml', 'beauty-personal-care', 'GL-VITC-30', 349, 100, false, true, 'Brightening serum with 15% vitamin C and hyaluronic acid.', '{"brand":"GlowLab","size":"30 ml"}'),
  ('glowlab-moisturizer', 'GlowLab Daily Moisturizer SPF30', 'beauty-personal-care', 'GL-MOIST-SPF30', 289, 120, false, true, 'Lightweight daily moisturizer with broad-spectrum SPF 30 protection.', '{"brand":"GlowLab","spf":30}'),
  ('barberco-beard-kit', 'Barber & Co Beard Care Kit', 'beauty-personal-care', 'BC-BEARD-KIT', 459, 45, false, true, 'Beard oil, balm, comb and brush in a gift-ready box.', '{"brand":"Barber & Co"}'),
  ('peak-yoga-mat', 'Peak Non-Slip Yoga Mat', 'sports-outdoors', NULL, 399, 0, true, true, '6mm cushioned yoga mat with a non-slip surface and carrying strap.', '{"brand":"Peak","thickness":"6 mm"}'),
  ('peak-dumbbell-set', 'Peak Adjustable Dumbbell Set 20kg', 'sports-outdoors', 'PEAK-DB-20', 1899, 18, false, true, 'Adjustable dumbbell set that converts to a barbell, up to 20kg.', '{"brand":"Peak","weight":"20 kg"}'),
  ('trailmate-backpack', 'TrailMate 40L Hiking Backpack', 'sports-outdoors', 'TM-PACK-40', 1299, 30, false, true, 'Water-resistant 40L backpack with a ventilated back panel and rain cover.', '{"brand":"TrailMate","capacity":"40 L"}'),
  ('book-pragmatic-merchant', 'The Pragmatic Merchant', 'books', 'BK-PRAG-MERCH', 249, 60, false, true, 'A practical guide to starting and growing a small online business.', '{"author":"L. Mansour","pages":288}'),
  ('book-egyptian-cooking', 'Cooking the Egyptian Way', 'books', 'BK-EGY-COOK', 329, 45, false, true, '120 classic Egyptian home recipes with step-by-step photos.', '{"author":"H. Salem","pages":320}'),
  ('book-atlas-of-stars', 'Atlas of the Stars', 'books', 'BK-ATLAS-STARS', 399, 25, false, true, 'An illustrated guide to constellations, planets and stargazing.', '{"author":"R. Fahmy","pages":240}'),
  ('brickworld-city-set', 'BrickWorld City Builder 500 pcs', 'toys-games', 'BW-CITY-500', 899, 40, false, true, '500-piece building set with vehicles, buildings and mini figures.', '{"brand":"BrickWorld","age":"6+"}'),
  ('quest-of-kings', 'Quest of Kings Board Game', 'toys-games', 'QOK-BOARD-01', 649, 25, false, true, 'Strategy board game for 2 to 5 players. About 45 minutes per game.', '{"brand":"Quest","players":"2-5"}');

INSERT INTO products (id, category_id, title, slug, sku, description, price, stock_quantity,
                      has_variants, attributes, is_active, created_at, updated_at)
SELECT pg_temp.uid('product:' || slug), pg_temp.uid('category:' || category_slug), title, slug, sku, description,
       price, CASE WHEN has_variants THEN 0 ELSE stock END, has_variants, attributes, active,
       CURRENT_TIMESTAMP - make_interval(days => (ROW_NUMBER() OVER (ORDER BY slug))::int),
       CURRENT_TIMESTAMP - make_interval(days => (ROW_NUMBER() OVER (ORDER BY slug))::int)
FROM seed_products
ON CONFLICT (id) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  title = EXCLUDED.title,
  slug = EXCLUDED.slug,
  sku = EXCLUDED.sku,
  description = EXCLUDED.description,
  price = EXCLUDED.price,
  stock_quantity = EXCLUDED.stock_quantity,
  has_variants = EXCLUDED.has_variants,
  attributes = EXCLUDED.attributes,
  is_active = EXCLUDED.is_active,
  updated_at = CURRENT_TIMESTAMP;

-- Product variants
CREATE TEMP TABLE seed_variants (
  product_slug text, sku text, variant_name text, price numeric, stock int,
  attributes jsonb, active boolean, with_image boolean
) ON COMMIT DROP;

INSERT INTO seed_variants VALUES
  ('nova-x5-smartphone', 'NX5-128-BLK', '128GB / Midnight Black', NULL, 25, '{"storage":"128GB","color":"Midnight Black"}', true, true),
  ('nova-x5-smartphone', 'NX5-128-BLU', '128GB / Ocean Blue', NULL, 18, '{"storage":"128GB","color":"Ocean Blue"}', true, true),
  ('nova-x5-smartphone', 'NX5-256-BLK', '256GB / Midnight Black', 17499, 12, '{"storage":"256GB","color":"Midnight Black"}', true, true),
  ('nova-x5-smartphone', 'NX5-256-BLU', '256GB / Ocean Blue', 17499, 0, '{"storage":"256GB","color":"Ocean Blue"}', true, true),
  ('kora-book-14', 'KB14-8-256', '8GB / 256GB', NULL, 14, '{"ram":"8GB","ssd":"256GB"}', true, false),
  ('kora-book-14', 'KB14-16-512', '16GB / 512GB', 29999, 9, '{"ram":"16GB","ssd":"512GB"}', true, false),
  ('kora-book-14', 'KB14-16-1TB', '16GB / 1TB', 34999, 5, '{"ram":"16GB","ssd":"1TB"}', true, false),
  ('nova-buds-pro', 'NBP-BLK', 'Black', NULL, 60, '{"color":"Black"}', true, true),
  ('nova-buds-pro', 'NBP-WHT', 'White', NULL, 45, '{"color":"White"}', true, true),
  ('nova-buds-pro', 'NBP-MNT', 'Mint', NULL, 20, '{"color":"Mint"}', true, true),
  ('terra-classic-tee', 'TCT-BLK-S', 'Black / S', NULL, 30, '{"color":"Black","size":"S"}', true, false),
  ('terra-classic-tee', 'TCT-BLK-M', 'Black / M', NULL, 40, '{"color":"Black","size":"M"}', true, false),
  ('terra-classic-tee', 'TCT-BLK-L', 'Black / L', NULL, 35, '{"color":"Black","size":"L"}', true, false),
  ('terra-classic-tee', 'TCT-WHT-M', 'White / M', NULL, 25, '{"color":"White","size":"M"}', true, false),
  ('terra-classic-tee', 'TCT-WHT-L', 'White / L', NULL, 20, '{"color":"White","size":"L"}', true, false),
  ('terra-classic-tee', 'TCT-NVY-M', 'Navy / M', NULL, 15, '{"color":"Navy","size":"M"}', true, false),
  ('terra-classic-tee', 'TCT-NVY-L', 'Navy / L', NULL, 0, '{"color":"Navy","size":"L"}', true, false),
  ('terra-slim-jeans', 'TSJ-30', 'Indigo / 30', NULL, 12, '{"color":"Indigo","waist":30}', true, false),
  ('terra-slim-jeans', 'TSJ-32', 'Indigo / 32', NULL, 20, '{"color":"Indigo","waist":32}', true, false),
  ('terra-slim-jeans', 'TSJ-34', 'Indigo / 34', NULL, 18, '{"color":"Indigo","waist":34}', true, false),
  ('terra-slim-jeans', 'TSJ-36', 'Indigo / 36', NULL, 9, '{"color":"Indigo","waist":36}', true, false),
  ('terra-fleece-hoodie', 'THD-GRY-M', 'Grey / M', NULL, 22, '{"color":"Grey","size":"M"}', true, false),
  ('terra-fleece-hoodie', 'THD-GRY-L', 'Grey / L', NULL, 19, '{"color":"Grey","size":"L"}', true, false),
  ('terra-fleece-hoodie', 'THD-BLK-L', 'Black / L', NULL, 16, '{"color":"Black","size":"L"}', true, false),
  ('terra-fleece-hoodie', 'THD-BLK-XL', 'Black / XL', NULL, 8, '{"color":"Black","size":"XL"}', true, false),
  ('luna-summer-dress', 'LFD-S', 'Floral / S', NULL, 14, '{"pattern":"Floral","size":"S"}', true, false),
  ('luna-summer-dress', 'LFD-M', 'Floral / M', NULL, 20, '{"pattern":"Floral","size":"M"}', true, false),
  ('luna-summer-dress', 'LFD-L', 'Floral / L', NULL, 11, '{"pattern":"Floral","size":"L"}', true, false),
  ('luna-linen-shirt', 'LLS-S', 'Beige / S', NULL, 10, '{"color":"Beige","size":"S"}', true, false),
  ('luna-linen-shirt', 'LLS-M', 'Beige / M', NULL, 16, '{"color":"Beige","size":"M"}', true, false),
  ('luna-linen-shirt', 'LLS-L', 'Beige / L', NULL, 12, '{"color":"Beige","size":"L"}', true, false),
  ('stride-runner-x', 'SRX-40', 'Size 40', NULL, 8, '{"size":40}', true, false),
  ('stride-runner-x', 'SRX-41', 'Size 41', NULL, 12, '{"size":41}', true, false),
  ('stride-runner-x', 'SRX-42', 'Size 42', NULL, 15, '{"size":42}', true, false),
  ('stride-runner-x', 'SRX-43', 'Size 43', NULL, 10, '{"size":43}', true, false),
  ('stride-runner-x', 'SRX-44', 'Size 44', NULL, 6, '{"size":44}', true, false),
  ('stride-runner-x', 'SRX-45', 'Size 45', NULL, 3, '{"size":45}', true, false),
  ('oakwell-standing-desk', 'OSD-120-WAL', '120cm / Walnut', NULL, 8, '{"width":"120cm","finish":"Walnut"}', true, false),
  ('oakwell-standing-desk', 'OSD-140-WAL', '140cm / Walnut', 7499, 6, '{"width":"140cm","finish":"Walnut"}', true, false),
  ('oakwell-standing-desk', 'OSD-140-WHT', '140cm / White', 7499, 4, '{"width":"140cm","finish":"White"}', true, false),
  ('peak-yoga-mat', 'PYM-PUR', 'Purple', NULL, 40, '{"color":"Purple"}', true, true),
  ('peak-yoga-mat', 'PYM-TEL', 'Teal', NULL, 35, '{"color":"Teal"}', true, true),
  ('peak-yoga-mat', 'PYM-GRY', 'Grey', NULL, 28, '{"color":"Grey"}', true, true);

INSERT INTO product_variants (id, product_id, sku, variant_name, price, stock_quantity, attributes, is_active)
SELECT pg_temp.uid('variant:' || sku), pg_temp.uid('product:' || product_slug), sku, variant_name,
       price, stock, attributes, active
FROM seed_variants
ON CONFLICT (id) DO UPDATE SET
  product_id = EXCLUDED.product_id,
  sku = EXCLUDED.sku,
  variant_name = EXCLUDED.variant_name,
  price = EXCLUDED.price,
  stock_quantity = EXCLUDED.stock_quantity,
  attributes = EXCLUDED.attributes,
  is_active = EXCLUDED.is_active;

-- Product images use stable Unsplash CDN photo IDs so seeded image URLs keep working.
-- Re-running this file updates the URLs of existing rows (DO UPDATE below).
CREATE TEMP TABLE seed_image_keywords (slug text, image_key text) ON COMMIT DROP;

INSERT INTO seed_image_keywords VALUES
  ('nova-x5-smartphone', 'electronics'),
  ('aero-lite-5g', 'electronics'),
  ('kora-book-14', 'electronics'),
  ('lumina-ultrabook-13', 'electronics'),
  ('nova-buds-pro', 'audio'),
  ('aero-over-ear', 'audio'),
  ('pulse-mini-speaker', 'audio'),
  ('legacy-wired-earphones', 'audio'),
  ('terra-classic-tee', 'fashion'),
  ('terra-slim-jeans', 'fashion'),
  ('terra-fleece-hoodie', 'fashion'),
  ('luna-summer-dress', 'fashion'),
  ('luna-linen-shirt', 'fashion'),
  ('stride-runner-x', 'footwear'),
  ('stride-leather-slides', 'footwear'),
  ('chefly-air-fryer', 'kitchen'),
  ('chefly-blender', 'kitchen'),
  ('brewmate-espresso', 'kitchen'),
  ('oakwell-standing-desk', 'furniture'),
  ('oakwell-office-chair', 'furniture'),
  ('glowlab-vitc-serum', 'beauty'),
  ('glowlab-moisturizer', 'beauty'),
  ('barberco-beard-kit', 'beauty'),
  ('peak-yoga-mat', 'sports'),
  ('peak-dumbbell-set', 'sports'),
  ('trailmate-backpack', 'travel'),
  ('book-pragmatic-merchant', 'books'),
  ('book-egyptian-cooking', 'books'),
  ('book-atlas-of-stars', 'books'),
  ('brickworld-city-set', 'toys'),
  ('quest-of-kings', 'toys');

CREATE TEMP TABLE seed_image_assets (
  image_key text,
  sort_order int,
  photo_id text
) ON COMMIT DROP;

INSERT INTO seed_image_assets VALUES
  ('electronics', 1, 'photo-1511707171634-5f897ff02aa9'),
  ('electronics', 2, 'photo-1498050108023-c5249f4df085'),
  ('electronics', 3, 'photo-1526170375885-4d8ecf77b99f'),
  ('audio', 1, 'photo-1505740420928-5e560c06d30e'),
  ('audio', 2, 'photo-1590658268037-6bf12165a8df'),
  ('audio', 3, 'photo-1583394838336-acd977736f90'),
  ('fashion', 1, 'photo-1483985988355-763728e1935b'),
  ('fashion', 2, 'photo-1529139574466-a303027c1d8b'),
  ('fashion', 3, 'photo-1490481651871-ab68de25d43d'),
  ('footwear', 1, 'photo-1542291026-7eec264c27ff'),
  ('footwear', 2, 'photo-1543163521-1bf539c55dd2'),
  ('footwear', 3, 'photo-1600185365483-26d7a4cc7519'),
  ('kitchen', 1, 'photo-1556911220-e15b29be8c8f'),
  ('kitchen', 2, 'photo-1556912172-45b7abe8b7e1'),
  ('kitchen', 3, 'photo-1556911261-6bd341186b2f'),
  ('furniture', 1, 'photo-1503602642458-232111445657'),
  ('furniture', 2, 'photo-1555041469-a586c61ea9bc'),
  ('furniture', 3, 'photo-1556911220-e15b29be8c8f'),
  ('beauty', 1, 'photo-1556229010-6c3f2c9ca5f8'),
  ('beauty', 2, 'photo-1608571423902-eed4a5ad8108'),
  ('beauty', 3, 'photo-1608248543803-ba4f8c70ae0b'),
  ('sports', 1, 'photo-1518611012118-696072aa579a'),
  ('sports', 2, 'photo-1542291026-7eec264c27ff'),
  ('sports', 3, 'photo-1503602642458-232111445657'),
  ('travel', 1, 'photo-1622560480654-d96214fdc887'),
  ('travel', 2, 'photo-1498050108023-c5249f4df085'),
  ('travel', 3, 'photo-1511707171634-5f897ff02aa9'),
  ('books', 1, 'photo-1512820790803-83ca734da794'),
  ('books', 2, 'photo-1544947950-fa07a98d237f'),
  ('books', 3, 'photo-1512820790803-83ca734da794'),
  ('toys', 1, 'photo-1593085512500-5d55148d6f0d'),
  ('toys', 2, 'photo-1596461404969-9ae70f2830c1'),
  ('toys', 3, 'photo-1593085512500-5d55148d6f0d');

INSERT INTO product_images (id, product_id, variant_id, image_url, is_primary, sort_order)
SELECT pg_temp.uid('image:' || p.slug || ':' || n), pg_temp.uid('product:' || p.slug), NULL,
       'https://images.unsplash.com/' || a.photo_id || '?auto=format&fit=crop&w=800&q=80',
       n = 1, n - 1
FROM seed_products p
JOIN seed_image_keywords k ON k.slug = p.slug
CROSS JOIN generate_series(1, 3) AS n
JOIN seed_image_assets a ON a.image_key = k.image_key AND a.sort_order = n
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url;

-- Variant photos use the first stable image assigned to their product.
INSERT INTO product_images (id, product_id, variant_id, image_url, is_primary, sort_order)
SELECT pg_temp.uid('image:variant:' || v.sku), pg_temp.uid('product:' || v.product_slug), pg_temp.uid('variant:' || v.sku),
       'https://images.unsplash.com/' || a.photo_id || '?auto=format&fit=crop&w=800&q=80',
       TRUE, 0
FROM seed_variants v
JOIN seed_image_keywords k ON k.slug = v.product_slug
JOIN seed_image_assets a ON a.image_key = k.image_key AND a.sort_order = 1
WHERE v.with_image
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url;

-- Coupons
INSERT INTO coupons (id, code, discount_type, discount_value, min_order_amount, max_discount,
                     usage_limit, per_user_limit, starts_at, expires_at, is_active)
VALUES

  (pg_temp.uid('coupon:WELCOME10'), 'WELCOME10', 'percentage', 10, 200, 150, 1000, 1, CURRENT_TIMESTAMP + make_interval(days => -90), CURRENT_TIMESTAMP + make_interval(days => 180), true),
  (pg_temp.uid('coupon:SAVE100'), 'SAVE100', 'fixed', 100, 1000, NULL, 500, 2, CURRENT_TIMESTAMP + make_interval(days => -60), CURRENT_TIMESTAMP + make_interval(days => 120), true),
  (pg_temp.uid('coupon:SUMMER25'), 'SUMMER25', 'percentage', 25, 500, 500, NULL, NULL, CURRENT_TIMESTAMP + make_interval(days => -200), CURRENT_TIMESTAMP + make_interval(days => -30), true),
  (pg_temp.uid('coupon:BLACKFRIDAY'), 'BLACKFRIDAY', 'percentage', 40, 1000, 1000, 2000, 1, CURRENT_TIMESTAMP + make_interval(days => 30), CURRENT_TIMESTAMP + make_interval(days => 37), true),
  (pg_temp.uid('coupon:VIP15'), 'VIP15', 'percentage', 15, 0, NULL, NULL, NULL, CURRENT_TIMESTAMP + make_interval(days => -30), CURRENT_TIMESTAMP + make_interval(days => 365), false)
ON CONFLICT DO NOTHING;

-- Orders
CREATE TEMP TABLE seed_orders (
  key text, email text, status text, payment_method text, payment_status text, coupon_code text,
  hours_ago int, address_title text, shipment_status text, carrier text, notes text
) ON COMMIT DROP;

INSERT INTO seed_orders VALUES
  ('demo01', 'ahmed.hassan@example.com', 'delivered', 'cod', 'paid', 'WELCOME10', 960, 'Home', 'delivered', 'SwiftExpress', NULL),
  ('demo02', 'mona.ibrahim@example.com', 'delivered', 'online', 'paid', NULL, 840, 'Home', 'delivered', 'NileCourier', NULL),
  ('demo03', 'karim.mostafa@example.com', 'delivered', 'online', 'paid', 'SAVE100', 720, 'Home', 'delivered', 'DeltaShip', 'Please call before delivery'),
  ('demo04', 'ahmed.hassan@example.com', 'shipped', 'online', 'paid', NULL, 120, 'Work', 'in_transit', 'SwiftExpress', NULL),
  ('demo05', 'nour.elsayed@example.com', 'shipped', 'cod', 'pending', NULL, 72, 'Home', 'out_for_delivery', 'NileCourier', 'Leave with the doorman if I am out'),
  ('demo06', 'youssef.adel@example.com', 'processing', 'online', 'paid', NULL, 48, 'Home', NULL, NULL, NULL),
  ('demo07', 'mona.ibrahim@example.com', 'confirmed', 'online', 'paid', NULL, 24, 'Home', NULL, NULL, NULL),
  ('demo08', 'salma.farouk@example.com', 'pending', 'cod', 'pending', NULL, 1, 'Home', NULL, NULL, NULL),
  ('demo09', 'omar.khaled@example.com', 'pending', 'cod', 'pending', NULL, 2, 'Home', NULL, NULL, 'Gift wrap if possible'),
  ('demo10', 'karim.mostafa@example.com', 'cancelled', 'cod', 'failed', NULL, 480, 'Home', NULL, NULL, NULL),
  ('demo11', 'hana.mahmoud@example.com', 'returned', 'online', 'paid', NULL, 600, 'Home', 'delivered', 'DeltaShip', NULL),
  ('demo12', 'tarek.nabil@example.com', 'refunded', 'online', 'refunded', NULL, 1080, 'Home', 'delivered', 'SwiftExpress', NULL),
  ('demo13', 'dina.samir@example.com', 'cancelled', 'online', 'failed', NULL, 240, 'Home', NULL, NULL, NULL),
  ('demo14', 'ahmed.hassan@example.com', 'delivered', 'online', 'paid', 'SAVE100', 360, 'Home', 'delivered', 'NileCourier', NULL);

CREATE TEMP TABLE seed_order_items (order_key text, product_slug text, variant_sku text, quantity int) ON COMMIT DROP;

INSERT INTO seed_order_items VALUES
  ('demo01', 'terra-classic-tee', 'TCT-BLK-M', 2),
  ('demo01', 'terra-slim-jeans', 'TSJ-32', 1),
  ('demo02', 'nova-buds-pro', 'NBP-WHT', 1),
  ('demo02', 'aero-over-ear', NULL, 1),
  ('demo03', 'chefly-air-fryer', NULL, 1),
  ('demo03', 'chefly-blender', NULL, 1),
  ('demo04', 'kora-book-14', 'KB14-16-512', 1),
  ('demo05', 'stride-runner-x', 'SRX-42', 1),
  ('demo05', 'stride-leather-slides', NULL, 1),
  ('demo06', 'nova-x5-smartphone', 'NX5-128-BLU', 1),
  ('demo07', 'luna-summer-dress', 'LFD-M', 1),
  ('demo07', 'luna-linen-shirt', 'LLS-M', 1),
  ('demo08', 'glowlab-vitc-serum', NULL, 2),
  ('demo08', 'glowlab-moisturizer', NULL, 1),
  ('demo09', 'peak-yoga-mat', 'PYM-TEL', 1),
  ('demo10', 'brewmate-espresso', NULL, 1),
  ('demo11', 'trailmate-backpack', NULL, 1),
  ('demo12', 'oakwell-office-chair', NULL, 1),
  ('demo13', 'lumina-ultrabook-13', NULL, 1),
  ('demo14', 'terra-fleece-hoodie', 'THD-GRY-L', 1),
  ('demo14', 'peak-dumbbell-set', NULL, 1);

CREATE TEMP TABLE seed_priced_items ON COMMIT DROP AS
SELECT i.order_key, p.id AS product_id, v.id AS variant_id, p.title, v.variant_name,
       COALESCE(v.sku, p.sku) AS sku, COALESCE(v.price, p.price) AS unit_price, i.quantity,
       ROUND(COALESCE(v.price, p.price) * i.quantity, 2) AS line_total
FROM seed_order_items i
JOIN products p ON p.id = pg_temp.uid('product:' || i.product_slug)
LEFT JOIN product_variants v ON v.id = pg_temp.uid('variant:' || i.variant_sku);

CREATE TEMP TABLE seed_order_totals ON COMMIT DROP AS
WITH sub AS (
  SELECT order_key, SUM(line_total) AS subtotal FROM seed_priced_items GROUP BY order_key
),
disc AS (
  SELECT o.key AS order_key, s.subtotal,
         CASE WHEN c.id IS NULL THEN 0::numeric
              ELSE LEAST(
                     s.subtotal,
                     COALESCE(c.max_discount, 1000000000000),
                     CASE WHEN c.discount_type = 'percentage'
                          THEN ROUND(s.subtotal * c.discount_value / 100, 2)
                          ELSE c.discount_value END)
         END AS discount
  FROM seed_orders o
  JOIN sub s ON s.order_key = o.key
  LEFT JOIN coupons c ON c.code = o.coupon_code
)
SELECT order_key, subtotal, discount,
       CASE WHEN subtotal - discount >= 500 THEN 0 ELSE 50 END AS shipping,
       subtotal - discount + CASE WHEN subtotal - discount >= 500 THEN 0 ELSE 50 END AS total
FROM disc;

INSERT INTO orders (id, order_number, user_id, status, subtotal, discount_total, shipping_fee, total_amount,
                    shipping_address, shipping_phone, notes, created_at, updated_at)
SELECT pg_temp.uid('order:' || o.key),
       'ORD-' || to_char(x.ts, 'YYYYMMDD') || '-' || upper(o.key),
       pg_temp.uid('user:' || o.email), o.status, t.subtotal, t.discount, t.shipping, t.total,
       a.address_line || ', ' || a.city || ', ' || a.country || COALESCE(', ' || a.postal_code, ''),
       COALESCE(u.phone, '01000000099'), o.notes, x.ts, x.ts + INTERVAL '10 minutes'
FROM seed_orders o
JOIN seed_order_totals t ON t.order_key = o.key
JOIN seed_users u ON u.email = o.email
JOIN seed_addresses a ON a.email = o.email AND a.title = o.address_title
CROSS JOIN LATERAL (SELECT CURRENT_TIMESTAMP - make_interval(hours => o.hours_ago) AS ts) AS x
ON CONFLICT DO NOTHING;

INSERT INTO order_items (id, order_id, product_id, product_title_snapshot, variant_id, sku_snapshot,
                         unit_price, quantity, line_total)
SELECT pg_temp.uid('orderitem:' || order_key || ':' || sku), pg_temp.uid('order:' || order_key), product_id,
       LEFT(title || COALESCE(' (' || variant_name || ')', ''), 200), variant_id, sku,
       unit_price, quantity, line_total
FROM seed_priced_items
ON CONFLICT DO NOTHING;

INSERT INTO payments (id, order_id, payment_method, payment_status, provider, transaction_ref, amount,
                      metadata, paid_at, created_at, updated_at)
SELECT pg_temp.uid('payment:' || o.key), pg_temp.uid('order:' || o.key), o.payment_method, o.payment_status,
       CASE WHEN o.payment_method = 'online' THEN 'mock' END,
       CASE WHEN o.payment_method = 'online' THEN 'mock_demo_' || o.key END,
       t.total,
       CASE WHEN o.payment_status = 'refunded'
            THEN jsonb_build_object('refundedAt', (x.ts + INTERVAL '12 days')::text,
                                    'originalPaidAt', (x.ts + INTERVAL '5 minutes')::text)
            ELSE '{}'::jsonb END,
       CASE WHEN o.payment_status = 'paid'
            THEN x.ts + CASE WHEN o.payment_method = 'cod' THEN INTERVAL '3 days' ELSE INTERVAL '5 minutes' END END,
       x.ts, x.ts + INTERVAL '10 minutes'
FROM seed_orders o
JOIN seed_order_totals t ON t.order_key = o.key
CROSS JOIN LATERAL (SELECT CURRENT_TIMESTAMP - make_interval(hours => o.hours_ago) AS ts) AS x
ON CONFLICT DO NOTHING;

INSERT INTO shipments (id, order_id, carrier_name, tracking_number, status, shipped_at, delivered_at,
                       created_at, updated_at)
SELECT pg_temp.uid('shipment:' || o.key), pg_temp.uid('order:' || o.key), o.carrier,
       'TRK-' || upper(o.key), o.shipment_status,
       CASE WHEN o.shipment_status = 'pending' THEN NULL ELSE x.ts + INTERVAL '1 day' END,
       CASE WHEN o.shipment_status = 'delivered' THEN x.ts + INTERVAL '3 days' END,
       x.ts + INTERVAL '12 hours', x.ts + INTERVAL '12 hours'
FROM seed_orders o
CROSS JOIN LATERAL (SELECT CURRENT_TIMESTAMP - make_interval(hours => o.hours_ago) AS ts) AS x
WHERE o.shipment_status IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO coupon_usages (id, coupon_id, user_id, order_id, discount_amount, used_at)
SELECT pg_temp.uid('usage:' || o.key), c.id, pg_temp.uid('user:' || o.email), pg_temp.uid('order:' || o.key),
       t.discount, x.ts
FROM seed_orders o
JOIN coupons c ON c.code = o.coupon_code
JOIN seed_order_totals t ON t.order_key = o.key
CROSS JOIN LATERAL (SELECT CURRENT_TIMESTAMP - make_interval(hours => o.hours_ago) AS ts) AS x
WHERE o.status <> 'cancelled'
ON CONFLICT DO NOTHING;

UPDATE coupons c
SET used_count = u.total
FROM (SELECT coupon_id, COUNT(*)::int AS total FROM coupon_usages GROUP BY coupon_id) u
WHERE u.coupon_id = c.id;

-- Reviews
INSERT INTO reviews (id, user_id, product_id, rating, comment, created_at)
SELECT pg_temp.uid('review:' || email || ':' || product_slug), pg_temp.uid('user:' || email),
       pg_temp.uid('product:' || product_slug), rating, comment,
       CURRENT_TIMESTAMP - make_interval(days => days_ago)
FROM (VALUES

  ('ahmed.hassan@example.com', 'terra-classic-tee', 5, 'Great fabric and the fit is exactly as described. Ordered a second one.', 35),
  ('ahmed.hassan@example.com', 'terra-slim-jeans', 4, 'Comfortable stretch denim. Runs very slightly small, so size up if unsure.', 35),
  ('ahmed.hassan@example.com', 'terra-fleece-hoodie', 5, 'Warm, soft and well made. My new favourite hoodie.', 10),
  ('ahmed.hassan@example.com', 'peak-dumbbell-set', 4, 'Solid build and easy to adjust. The case could be sturdier.', 10),
  ('mona.ibrahim@example.com', 'nova-buds-pro', 5, 'Noise cancelling is impressive and the battery lasts for days.', 30),
  ('mona.ibrahim@example.com', 'aero-over-ear', 4, 'Very comfortable for long calls. Bass is strong.', 30),
  ('mona.ibrahim@example.com', 'luna-summer-dress', 4, 'Lovely fabric, true to size.', 5),
  ('karim.mostafa@example.com', 'chefly-air-fryer', 5, 'Fries everything evenly and cleans up in a minute.', 25),
  ('karim.mostafa@example.com', 'chefly-blender', 3, 'Powerful, but quite loud.', 25),
  ('nour.elsayed@example.com', 'nova-x5-smartphone', 5, 'Fast, beautiful screen and the camera is excellent at night.', 20),
  ('nour.elsayed@example.com', 'kora-book-14', 4, 'Great value laptop for study and office work.', 18),
  ('nour.elsayed@example.com', 'glowlab-vitc-serum', 5, 'Visible glow after two weeks. Light texture, no irritation.', 12),
  ('youssef.adel@example.com', 'nova-x5-smartphone', 4, 'Great phone. Charging speed is a real highlight.', 15),
  ('youssef.adel@example.com', 'aero-lite-5g', 4, 'Excellent budget phone, battery easily lasts a full day.', 22),
  ('youssef.adel@example.com', 'stride-runner-x', 5, 'Light, cushioned and great grip on wet roads.', 14),
  ('salma.farouk@example.com', 'luna-summer-dress', 5, 'Beautiful print and very breathable in the heat.', 9),
  ('salma.farouk@example.com', 'luna-linen-shirt', 4, 'Perfect for summer. Wrinkles a bit, as linen does.', 9),
  ('salma.farouk@example.com', 'glowlab-moisturizer', 4, 'Absorbs quickly and leaves no white cast.', 16),
  ('omar.khaled@example.com', 'pulse-mini-speaker', 2, 'Sound is good but it is always out of stock when I want another.', 40),
  ('omar.khaled@example.com', 'peak-yoga-mat', 5, 'Great grip and nicely cushioned.', 8),
  ('omar.khaled@example.com', 'brickworld-city-set', 5, 'My kids spent the whole weekend building it.', 11),
  ('hana.mahmoud@example.com', 'trailmate-backpack', 4, 'Roomy and comfortable on long hikes.', 21),
  ('hana.mahmoud@example.com', 'quest-of-kings', 5, 'We play it every Friday night. Easy to learn, hard to master.', 13),
  ('hana.mahmoud@example.com', 'book-egyptian-cooking', 5, 'Clear recipes and beautiful photos.', 27),
  ('tarek.nabil@example.com', 'oakwell-office-chair', 2, 'Back support was not right for me.', 33),
  ('tarek.nabil@example.com', 'oakwell-standing-desk', 5, 'Sturdy and quiet. The memory presets are very handy.', 19),
  ('tarek.nabil@example.com', 'brewmate-espresso', 4, 'Good crema and a decent steam wand for the price.', 24),
  ('dina.samir@example.com', 'lumina-ultrabook-13', 5, 'Light as a feather and the display is stunning.', 7),
  ('dina.samir@example.com', 'nova-buds-pro', 4, 'Comfortable fit. Case could be smaller.', 6),
  ('dina.samir@example.com', 'terra-classic-tee', 3, 'Nice material, but the neck is a little tight.', 4),
  ('dina.samir@example.com', 'book-atlas-of-stars', 5, 'A gorgeous book that makes stargazing approachable.', 3)
) AS r(email, product_slug, rating, comment, days_ago)
ON CONFLICT DO NOTHING;

-- Wishlists
INSERT INTO wishlist_items (id, user_id, product_id, variant_id)
SELECT pg_temp.uid('wishlist:' || email || ':' || product_slug || ':' || COALESCE(variant_sku, '')),
       pg_temp.uid('user:' || email), pg_temp.uid('product:' || product_slug),
       CASE WHEN variant_sku IS NULL THEN NULL ELSE pg_temp.uid('variant:' || variant_sku) END
FROM (VALUES

  ('ahmed.hassan@example.com', 'nova-x5-smartphone', NULL),
  ('ahmed.hassan@example.com', 'lumina-ultrabook-13', NULL),
  ('mona.ibrahim@example.com', 'stride-runner-x', 'SRX-40'),
  ('mona.ibrahim@example.com', 'glowlab-vitc-serum', NULL),
  ('nour.elsayed@example.com', 'oakwell-standing-desk', 'OSD-140-WHT'),
  ('nour.elsayed@example.com', 'brewmate-espresso', NULL),
  ('dina.samir@example.com', 'nova-buds-pro', 'NBP-MNT'),
  ('hana.mahmoud@example.com', 'terra-slim-jeans', 'TSJ-34')
) AS w(email, product_slug, variant_sku)
ON CONFLICT DO NOTHING;

-- Cart items
INSERT INTO cart_items (id, cart_id, product_id, variant_id, quantity)
SELECT pg_temp.uid('cartitem:' || email || ':' || product_slug || ':' || COALESCE(variant_sku, '')),
       pg_temp.uid('cart:' || email), pg_temp.uid('product:' || product_slug),
       CASE WHEN variant_sku IS NULL THEN NULL ELSE pg_temp.uid('variant:' || variant_sku) END, quantity
FROM (VALUES

  ('ahmed.hassan@example.com', 'terra-fleece-hoodie', 'THD-BLK-L', 1),
  ('ahmed.hassan@example.com', 'aero-over-ear', NULL, 1),
  ('mona.ibrahim@example.com', 'nova-x5-smartphone', 'NX5-256-BLK', 1),
  ('salma.farouk@example.com', 'stride-runner-x', 'SRX-41', 1),
  ('salma.farouk@example.com', 'peak-yoga-mat', 'PYM-PUR', 2),
  ('tarek.nabil@example.com', 'oakwell-standing-desk', 'OSD-140-WAL', 1)
) AS c(email, product_slug, variant_sku, quantity)
ON CONFLICT DO NOTHING;

-- Storefront images (site_images): category icons, feature boxes, hero banners, offer panels
-- Icons are SVGs from the Iconify API (lucide set); banners/panels are keyword-matched photos.

-- 1) Category icons (one per category)
INSERT INTO site_images (id, image_type, title, subtitle, image_url, alt_text, link_url, category_id, sort_order, is_active)
SELECT pg_temp.uid('siteimage:category_icon:' || c.slug), 'category_icon', c.name, NULL,
       'https://api.iconify.design/lucide/' || i.icon || '.svg',
       c.name || ' icon', '/categories/' || c.slug, c.id, i.sort_order, c.is_active
FROM (VALUES
  ('electronics', 'cpu', 1),
  ('smartphones', 'smartphone', 2),
  ('laptops', 'laptop', 3),
  ('headphones-audio', 'headphones', 4),
  ('fashion', 'shirt', 5),
  ('mens-clothing', 'shirt', 6),
  ('womens-clothing', 'shopping-bag', 7),
  ('shoes', 'footprints', 8),
  ('home-kitchen', 'house', 9),
  ('kitchen-appliances', 'cooking-pot', 10),
  ('furniture', 'sofa', 11),
  ('beauty-personal-care', 'sparkles', 12),
  ('sports-outdoors', 'dumbbell', 13),
  ('books', 'book-open', 14),
  ('toys-games', 'puzzle', 15),
  ('seasonal-archive', 'archive', 16)
) AS i(slug, icon, sort_order)
JOIN categories c ON c.slug = i.slug
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url, title = EXCLUDED.title,
  sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active;

-- 2) Feature boxes (the small "Free shipping / Secure payment ..." tiles)
INSERT INTO site_images (id, image_type, title, subtitle, image_url, alt_text, sort_order)
SELECT pg_temp.uid('siteimage:feature_icon:' || key), 'feature_icon', title, subtitle,
       'https://api.iconify.design/lucide/' || icon || '.svg', title || ' icon', sort_order
FROM (VALUES
  ('free-shipping', 'Free Shipping', 'On orders over 1,000 EGP', 'truck', 1),
  ('secure-payment', 'Secure Payment', '100% protected online payments', 'shield-check', 2),
  ('easy-returns', 'Easy Returns', 'Return within 14 days', 'rotate-ccw', 3),
  ('support', '24/7 Support', 'We are here whenever you need us', 'headset', 4),
  ('cod', 'Cash on Delivery', 'Pay when your order arrives', 'banknote', 5)
) AS f(key, title, subtitle, icon, sort_order)
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url, title = EXCLUDED.title,
  subtitle = EXCLUDED.subtitle, sort_order = EXCLUDED.sort_order;

-- 3) Hero banners (home page slider)
INSERT INTO site_images (id, image_type, title, subtitle, image_url, alt_text, link_url, category_id, sort_order)
SELECT pg_temp.uid('siteimage:hero_banner:' || b.key), 'hero_banner', b.title, b.subtitle,
       'https://images.unsplash.com/' || b.photo_id || '?auto=format&fit=crop&w=1600&q=80',
       b.alt_text, '/categories/' || b.category_slug, pg_temp.uid('category:' || b.category_slug), b.sort_order
FROM (VALUES
  ('tech', 'Latest Tech Deals', 'Smartphones, laptops and audio gear', 'photo-1498050108023-c5249f4df085', 'Smartphone and laptop on a desk', 'electronics', 1),
  ('fashion', 'New Season Fashion', 'Fresh styles for men and women', 'photo-1483985988355-763728e1935b', 'Clothes on a fashion rack', 'fashion', 2),
  ('home', 'Upgrade Your Kitchen', 'Air fryers, blenders and coffee machines', 'photo-1556911220-e15b29be8c8f', 'Modern kitchen with appliances', 'kitchen-appliances', 3)
) AS b(key, title, subtitle, photo_id, alt_text, category_slug, sort_order)
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url, title = EXCLUDED.title,
  subtitle = EXCLUDED.subtitle, sort_order = EXCLUDED.sort_order;

-- 4) Offer panels (linked to coupons; dates follow the coupon dates)
INSERT INTO site_images (id, image_type, title, subtitle, image_url, alt_text, link_url, coupon_id, sort_order, is_active, starts_at, ends_at)
SELECT pg_temp.uid('siteimage:promo_panel:' || c.code), 'promo_panel', p.title, p.subtitle,
       'https://images.unsplash.com/' || p.photo_id || '?auto=format&fit=crop&w=800&q=80',
       p.alt_text, p.link_url, c.id, p.sort_order, c.is_active AND c.expires_at > CURRENT_TIMESTAMP,
       c.starts_at, c.expires_at
FROM (VALUES
  ('WELCOME10', 'Welcome Offer: 10% Off', 'Use code WELCOME10 on your first order', 'photo-1512820790803-83ca734da794', 'Shopping bags and a gift', '/products', 1),
  ('SAVE100', 'Save 100 EGP', 'Use code SAVE100 on orders over 1,000 EGP', 'photo-1498050108023-c5249f4df085', 'Shopping cart in a store', '/products', 2),
  ('BLACKFRIDAY', 'Black Friday: 40% Off', 'Coming soon. Use code BLACKFRIDAY', 'photo-1483985988355-763728e1935b', 'Black Friday sale sign', '/products', 3),
  ('SUMMER25', 'Summer Sale: 25% Off', 'Ended. Use code SUMMER25 next summer', 'photo-1556912172-45b7abe8b7e1', 'Summer beach scene', '/products', 4)
) AS p(code, title, subtitle, photo_id, alt_text, link_url, sort_order)
JOIN coupons c ON c.code = p.code
ON CONFLICT (id) DO UPDATE SET image_url = EXCLUDED.image_url, title = EXCLUDED.title,
  subtitle = EXCLUDED.subtitle, is_active = EXCLUDED.is_active,
  starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at;

COMMIT;

SELECT 'users' AS "table", COUNT(*) AS rows FROM users
UNION ALL SELECT 'categories', COUNT(*) FROM categories
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'product_variants', COUNT(*) FROM product_variants
UNION ALL SELECT 'product_images', COUNT(*) FROM product_images
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'payments', COUNT(*) FROM payments
UNION ALL SELECT 'shipments', COUNT(*) FROM shipments
UNION ALL SELECT 'coupons', COUNT(*) FROM coupons
UNION ALL SELECT 'reviews', COUNT(*) FROM reviews
UNION ALL SELECT 'wishlist_items', COUNT(*) FROM wishlist_items
UNION ALL SELECT 'cart_items', COUNT(*) FROM cart_items
UNION ALL SELECT 'site_images', COUNT(*) FROM site_images;