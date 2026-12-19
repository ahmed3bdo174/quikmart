// Auth business logic: registration, login with bcrypt, JWT issuing, and
// profile/password management.
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const env = require("../../config/env");
const { pool, withTransaction } = require("../../config/db");
const mailer = require("../../config/mailer");
const ApiError = require("../../utils/ApiError");
// 12 rounds is the current OWASP-recommended bcrypt cost factor
const BCRYPT_ROUNDS = 12;
const PASSWORD_RESET_CODE_MINUTES = 10;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;
const DUMMY_RESET_USER_ID = "00000000-0000-0000-0000-000000000000";
// Precomputed hash so login does a bcrypt compare even when the email doesn't
// exist, preventing user-enumeration via response timing
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_ROUNDS);
// Columns safe to expose in API responses (never includes password_hash)
const USER_COLUMNS = "id, full_name, email, phone, role, is_active, created_at";
// Maps a DB row to the public user shape; drops sensitive/internal fields
const toPublicUser = (row) => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  phone: row.phone,
  role: row.role,
  createdAt: row.created_at,
});
// Signs a short-lived JWT carrying only the user id in `sub`
const signToken = (userId) =>
  jwt.sign({ sub: userId }, env.jwt.secret, {
    algorithm: "HS256",
    expiresIn: env.jwt.expiresIn,
  });
const register = async ({ fullName, email, password, phone }) => {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    // User row and their empty cart are created atomically
    const row = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO users (full_name, email, password_hash, phone)
         VALUES ($1, $2, $3, $4)
         RETURNING ${USER_COLUMNS}`,
        [fullName, email, passwordHash, phone ?? null]
      );
      await client.query(`INSERT INTO carts (user_id) VALUES ($1)`, [
        rows[0].id,
      ]);
      return rows[0];
    });
    return { user: toPublicUser(row), token: signToken(row.id) };
  } catch (err) {
    // 23505 = unique violation on email
    if (err.code === "23505") {
      throw ApiError.conflict("Email is already registered");
    }
    throw err;
  }
};
const login = async ({ email, password }) => {
  const { rows } = await pool.query(
    `SELECT ${USER_COLUMNS}, password_hash
     FROM users
     WHERE lower(email) = lower($1)`,
    [email]
  );
  const row = rows[0];
  // Compare against DUMMY_HASH when the user doesn't exist so timing is equal
  const isValid = await bcrypt.compare(
    password,
    row ? row.password_hash : DUMMY_HASH
  );
  if (!row || !isValid) {
    throw ApiError.unauthorized("Invalid email or password");
  }
  if (!row.is_active) {
    throw ApiError.forbidden("Account is disabled");
  }
  return { user: toPublicUser(row), token: signToken(row.id) };
};
const getProfile = async (userId) => {
  const { rows } = await pool.query(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [userId]
  );
  if (!rows[0]) throw ApiError.notFound("User not found");
  return toPublicUser(rows[0]);
};
const updateProfile = async (userId, { fullName, phone }) => {
  // Builds a dynamic UPDATE containing only the fields that were sent
  const sets = [];
  const values = [];
  if (fullName !== undefined) {
    values.push(fullName);
    sets.push(`full_name = $${values.length}`);
  }
  if (phone !== undefined) {
    values.push(phone);
    sets.push(`phone = $${values.length}`);
  }
  values.push(userId);
  const { rows } = await pool.query(
    `UPDATE users
     SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP
     WHERE id = $${values.length}
     RETURNING ${USER_COLUMNS}`,
    values
  );
  if (!rows[0]) throw ApiError.notFound("User not found");
  return toPublicUser(rows[0]);
};
const changePassword = async (userId, { currentPassword, newPassword }) => {
  const { rows } = await pool.query(
    `SELECT password_hash FROM users WHERE id = $1`,
    [userId]
  );
  if (!rows[0]) throw ApiError.notFound("User not found");
  const matches = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!matches) throw ApiError.badRequest("Current password is incorrect");
  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await pool.query(
    `UPDATE users
     SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [newHash, userId]
  );
};
const hashResetCode = (userId, code) =>
  crypto
    .createHmac("sha256", env.jwt.secret)
    .update(`${userId}:${code}`)
    .digest("hex");
const matchesResetCode = (userId, code, storedHash) => {
  const isStoredHashValid =
    typeof storedHash === "string" && /^[a-f0-9]{64}$/i.test(storedHash.trim());
  const expectedHash = isStoredHashValid
    ? Buffer.from(storedHash.trim(), "hex")
    : Buffer.alloc(32);
  const suppliedHash = Buffer.from(hashResetCode(userId, code), "hex");
  return crypto.timingSafeEqual(suppliedHash, expectedHash) && isStoredHashValid;
};
const requestPasswordReset = async ({ email }) => {
  if (!mailer.isConfigured) {
    console.error("Password reset email could not be sent: SMTP is not configured.");
    return;
  }
  const { rows } = await pool.query(
    `SELECT id, email
     FROM users
     WHERE lower(email) = lower($1) AND is_active = TRUE`,
    [email]
  );
  const user = rows[0];
  if (!user) return;

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codeHash = hashResetCode(user.id, code);
  await pool.query(
    `INSERT INTO password_reset_codes (user_id, code_hash, expires_at, attempts)
     VALUES ($1, $2, CURRENT_TIMESTAMP + ($3 * INTERVAL '1 minute'), 0)
     ON CONFLICT (user_id) DO UPDATE
       SET code_hash = EXCLUDED.code_hash,
           expires_at = EXCLUDED.expires_at,
           attempts = 0,
           created_at = CURRENT_TIMESTAMP`,
    [user.id, codeHash, PASSWORD_RESET_CODE_MINUTES]
  );

  try {
    await mailer.sendEmail({
      to: user.email,
      subject: "QuikMart password reset code",
      text: `Your QuikMart password reset code is ${code}. It expires in ${PASSWORD_RESET_CODE_MINUTES} minutes. If you did not request this, ignore this email.`,
      html: `<p>Your QuikMart password reset code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>It expires in ${PASSWORD_RESET_CODE_MINUTES} minutes. If you did not request this, ignore this email.</p>`,
    });
  } catch (error) {
    await pool.query(
      `DELETE FROM password_reset_codes
       WHERE user_id = $1 AND code_hash = $2`,
      [user.id, codeHash]
    );
    console.error(
      "Password reset email delivery failed:",
      error.code ?? "unknown mailer error"
    );
  }
};
const resetPassword = async ({ email, code, newPassword }) => {
  const isReset = await withTransaction(async (client) => {
    const { rows: users } = await client.query(
      `SELECT id
       FROM users
       WHERE lower(email) = lower($1) AND is_active = TRUE
       FOR UPDATE`,
      [email]
    );
    const user = users[0];
    const userId = user?.id ?? DUMMY_RESET_USER_ID;
    const { rows: resetCodes } = user
      ? await client.query(
          `SELECT code_hash, expires_at, attempts
           FROM password_reset_codes
           WHERE user_id = $1
           FOR UPDATE`,
          [user.id]
        )
      : { rows: [] };
    const resetCode = resetCodes[0];
    const matches = matchesResetCode(userId, code, resetCode?.code_hash);
    const isValid =
      user &&
      resetCode &&
      resetCode.attempts < PASSWORD_RESET_MAX_ATTEMPTS &&
      new Date(resetCode.expires_at).getTime() > Date.now() &&
      matches;

    if (!isValid) {
      if (user && resetCode && resetCode.attempts < PASSWORD_RESET_MAX_ATTEMPTS) {
        await client.query(
          `UPDATE password_reset_codes
           SET attempts = attempts + 1
           WHERE user_id = $1`,
          [user.id]
        );
      }
      return false;
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await client.query(
      `UPDATE users
       SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [passwordHash, user.id]
    );
    await client.query(`DELETE FROM password_reset_codes WHERE user_id = $1`, [
      user.id,
    ]);
    return true;
  });

  if (!isReset) {
    throw ApiError.badRequest("Verification code is invalid or expired");
  }
};
module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  requestPasswordReset,
  resetPassword,
};