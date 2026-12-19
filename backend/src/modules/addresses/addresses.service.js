// Address business logic. All queries are scoped by user_id so users can only
// touch their own addresses. Multi-step writes run in a transaction with row
// locks to keep the single-default-address invariant.
const { pool, withTransaction } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
// A user may store at most this many addresses
const MAX_ADDRESSES_PER_USER = 10;
const COLUMNS =
  "id, title, address_line, city, country, postal_code, is_default, created_at";
// Maps camelCase API fields to snake_case DB columns for dynamic UPDATEs
const FIELD_COLUMNS = {
  title: "title",
  addressLine: "address_line",
  city: "city",
  country: "country",
  postalCode: "postal_code",
  isDefault: "is_default",
};
// Serializes a DB row into the camelCase API shape
const toAddress = (row) => ({
  id: row.id,
  title: row.title,
  addressLine: row.address_line,
  city: row.city,
  country: row.country,
  postalCode: row.postal_code,
  isDefault: row.is_default,
  createdAt: row.created_at,
});
// Locks all of the user's address rows so concurrent writes can't race on
// the is_default flag
const lockUserAddresses = (client, userId) =>
  client.query(`SELECT id FROM addresses WHERE user_id = $1 FOR UPDATE`, [
    userId,
  ]);
// Clears the default flag on every address for the user
const clearDefault = (client, userId) =>
  client.query(
    `UPDATE addresses SET is_default = FALSE
     WHERE user_id = $1 AND is_default = TRUE`,
    [userId]
  );
const list = async (userId) => {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return rows.map(toAddress);
};
const getById = async (userId, addressId) => {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM addresses WHERE id = $1 AND user_id = $2`,
    [addressId, userId]
  );
  if (!rows[0]) throw ApiError.notFound("Address not found");
  return toAddress(rows[0]);
};
const create = async (userId, data) => {
  return withTransaction(async (client) => {
    const { rows: existing } = await lockUserAddresses(client, userId);
    if (existing.length >= MAX_ADDRESSES_PER_USER) {
      throw ApiError.badRequest(
        `You can save up to ${MAX_ADDRESSES_PER_USER} addresses`
      );
    }
    // The first address always becomes the default
    const makeDefault = data.isDefault || existing.length === 0;
    if (makeDefault) await clearDefault(client, userId);
    const { rows } = await client.query(
      `INSERT INTO addresses
         (user_id, title, address_line, city, country, postal_code, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${COLUMNS}`,
      [
        userId,
        data.title,
        data.addressLine,
        data.city,
        data.country,
        data.postalCode ?? null,
        makeDefault,
      ]
    );
    return toAddress(rows[0]);
  });
};
const update = async (userId, addressId, data) => {
  return withTransaction(async (client) => {
    await lockUserAddresses(client, userId);
    const { rows: current } = await client.query(
      `SELECT id, is_default FROM addresses WHERE id = $1 AND user_id = $2`,
      [addressId, userId]
    );
    if (!current[0]) throw ApiError.notFound("Address not found");
    // The default address can't be unset directly; pick another one instead
    if (data.isDefault === false && current[0].is_default) {
      throw ApiError.badRequest(
        "Set another address as default instead of unsetting this one"
      );
    }
    // Promoting to default clears the flag on all other addresses first
    if (data.isDefault === true && !current[0].is_default) {
      await clearDefault(client, userId);
    }
    const sets = [];
    const values = [];
    for (const [key, column] of Object.entries(FIELD_COLUMNS)) {
      if (data[key] !== undefined) {
        values.push(data[key]);
        sets.push(`${column} = $${values.length}`);
      }
    }
    values.push(addressId, userId);
    const { rows } = await client.query(
      `UPDATE addresses
       SET ${sets.join(", ")}
       WHERE id = $${values.length - 1} AND user_id = $${values.length}
       RETURNING ${COLUMNS}`,
      values
    );
    return toAddress(rows[0]);
  });
};
const setDefault = async (userId, addressId) => {
  return withTransaction(async (client) => {
    await lockUserAddresses(client, userId);
    const { rows: current } = await client.query(
      `SELECT id FROM addresses WHERE id = $1 AND user_id = $2`,
      [addressId, userId]
    );
    if (!current[0]) throw ApiError.notFound("Address not found");
    await clearDefault(client, userId);
    const { rows } = await client.query(
      `UPDATE addresses SET is_default = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING ${COLUMNS}`,
      [addressId, userId]
    );
    return toAddress(rows[0]);
  });
};
const remove = async (userId, addressId) => {
  await withTransaction(async (client) => {
    await lockUserAddresses(client, userId);
    const { rows } = await client.query(
      `DELETE FROM addresses
       WHERE id = $1 AND user_id = $2
       RETURNING is_default`,
      [addressId, userId]
    );
    if (!rows[0]) throw ApiError.notFound("Address not found");
    // If the deleted address was the default, promote the most recent one
    if (rows[0].is_default) {
      await client.query(
        `UPDATE addresses SET is_default = TRUE
         WHERE id = (
           SELECT id FROM addresses
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT 1
         )`,
        [userId]
      );
    }
  });
};
module.exports = { list, getById, create, update, setDefault, remove };