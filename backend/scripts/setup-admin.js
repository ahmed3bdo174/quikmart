const readline = require("node:readline/promises");
const bcrypt = require("bcryptjs");
const { z } = require("zod");
const { pool, withTransaction } = require("../src/config/db");
const { email: emailSchema } = require("../src/modules/auth/auth.validation");

const BCRYPT_ROUNDS = 12;
const PERMISSIONS = [
  ["products.manage", "Manage products, categories and variants"],
  ["orders.manage", "Manage orders, shipments and payments"],
  ["coupons.manage", "Manage coupons"],
  ["users.manage", "Manage users"],
  ["reviews.moderate", "Moderate and delete reviews"],
];
const nameSchema = z.string().trim().min(2).max(120);
const passwordSchema = z.string().min(8).max(72);

const ask = async (question) => {
  const prompt = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return await prompt.question(question);
  } finally {
    prompt.close();
  }
};

const askForPassword = (question) =>
  new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Run this command in an interactive terminal."));
      return;
    }

    let password = "";
    const cleanup = () => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
    };
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Admin setup cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(password);
          return;
        }
        if (character === "\u0008" || character === "\u007f") {
          password = password.slice(0, -1);
        } else if (!/[\u0000-\u001f]/.test(character)) {
          password += character;
        }
      }
    };

    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    input.on("data", onData);
  });

const setupAdmin = async () => {
  const fullName = nameSchema.parse((await ask("Admin full name: ")).trim());
  const email = emailSchema.parse((await ask("Admin email: ")).trim());
  const password = passwordSchema.parse(await askForPassword("New password: "));
  const confirmation = await askForPassword("Confirm password: ");
  if (password !== confirmation) {
    throw new Error("Passwords do not match.");
  }

  const answer = (await ask(
    "Demote all other admin accounts? Type yes to continue: "
  ))
    .trim()
    .toLowerCase();
  if (answer !== "yes") {
    throw new Error("Admin setup cancelled; no database changes were made.");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id
       FROM users
       WHERE lower(email) = lower($1)
       FOR UPDATE`,
      [email]
    );
    const existingUser = rows[0];

    await client.query(`DELETE FROM admin_permissions`);
    const demoted = await client.query(
      `UPDATE users
       SET role = 'customer', updated_at = CURRENT_TIMESTAMP
       WHERE role = 'admin' AND ($1::uuid IS NULL OR id <> $1)`,
      [existingUser?.id ?? null]
    );

    let userId;
    if (existingUser) {
      const { rows: updatedUsers } = await client.query(
        `UPDATE users
         SET full_name = $1,
             email = $2,
             password_hash = $3,
             role = 'admin',
             is_active = TRUE,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING id`,
        [fullName, email, passwordHash, existingUser.id]
      );
      userId = updatedUsers[0].id;
    } else {
      const { rows: createdUsers } = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role, is_active)
         VALUES ($1, $2, $3, 'admin', TRUE)
         RETURNING id`,
        [fullName, email, passwordHash]
      );
      userId = createdUsers[0].id;
    }

    await client.query(
      `INSERT INTO carts (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    await client.query(
      `INSERT INTO permissions (code, description)
       VALUES ${PERMISSIONS.map((_, index) => `($${index * 2 + 1}, $${index * 2 + 2})`).join(", ")}
       ON CONFLICT (code) DO NOTHING`,
      PERMISSIONS.flat()
    );
    await client.query(
      `INSERT INTO admin_permissions (user_id, permission_id, can_grant)
       SELECT $1, id, TRUE
       FROM permissions
       WHERE code = ANY($2::varchar[])
       ON CONFLICT (user_id, permission_id) DO UPDATE
         SET can_grant = TRUE, granted_by = NULL, granter_can_grant = NULL`,
      [userId, PERMISSIONS.map(([code]) => code)]
    );

    return { userId, demoted: demoted.rowCount };
  });

  console.log(
    `Admin account ready for ${email}; ${result.demoted} other admin account(s) demoted.`
  );
};

setupAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
