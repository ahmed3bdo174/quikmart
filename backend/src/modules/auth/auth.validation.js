// Zod schemas for auth endpoints. Password max is 72 chars because bcrypt
// silently truncates beyond that (the UTF-8 byte limit of the algorithm).
const { z } = require("zod");
const fullName = z.string().trim().min(2, "Full name is too short").max(120);
const emailPattern =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const email = z
  .string()
  .trim()
  .toLowerCase()
  .regex(emailPattern, "Invalid email address")
  .max(160);
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters");
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s-]{7,30}$/, "Invalid phone number");
const registerValidation = {
  // Email is normalized to lowercase so lookups can be case-insensitive
  body: z.object({
    fullName,
    email,
    password,
    phone: phone.optional(),
  }),
};
const loginValidation = {
  body: z.object({
    email,
    password: z.string().min(1, "Password is required").max(72),
  }),
};
const updateProfileValidation = {
  body: z
    .object({
      fullName: fullName.optional(),
      phone: phone.nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
const changePasswordValidation = {
  body: z
    .object({
      currentPassword: z.string().min(1, "Current password is required").max(72),
      newPassword: password,
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: "New password must be different from the current one",
      path: ["newPassword"],
    }),
};
const requestPasswordResetValidation = {
  body: z.object({ email }),
};
const resetPasswordValidation = {
  body: z.object({
    email,
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
    newPassword: password,
  }),
};
module.exports = {
  registerValidation,
  loginValidation,
  updateProfileValidation,
  changePasswordValidation,
  requestPasswordResetValidation,
  resetPasswordValidation,
  email,
};