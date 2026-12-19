const { pool } = require("../../config/db");

const toSiteImage = (row) => ({
  id: row.id,
  imageType: row.image_type,
  title: row.title,
  subtitle: row.subtitle,
  imageUrl: row.image_url,
  altText: row.alt_text,
  linkUrl: row.link_url,
  categoryId: row.category_id,
  couponId: row.coupon_id,
  sortOrder: row.sort_order,
});

const list = async ({ imageType } = {}) => {
  const values = [];
  const conditions = [
    "si.is_active",
    "(si.starts_at IS NULL OR si.starts_at <= CURRENT_TIMESTAMP)",
    "(si.ends_at IS NULL OR si.ends_at > CURRENT_TIMESTAMP)",
    `(
      si.image_type <> 'promo_panel'
      OR si.coupon_id IS NULL
      OR (
        cp.is_active
        AND (cp.starts_at IS NULL OR cp.starts_at <= CURRENT_TIMESTAMP)
        AND (cp.expires_at IS NULL OR cp.expires_at > CURRENT_TIMESTAMP)
      )
    )`,
  ];
  if (imageType) {
    values.push(imageType);
    conditions.push(`si.image_type = $${values.length}`);
  }

  const { rows } = await pool.query(
    `SELECT si.id, si.image_type, si.title, si.subtitle, si.image_url,
            si.alt_text, si.link_url, si.category_id, si.coupon_id, si.sort_order
     FROM site_images si
     LEFT JOIN coupons cp ON cp.id = si.coupon_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY si.sort_order, si.created_at`,
    values
  );
  return rows.map(toSiteImage);
};

module.exports = { list };
