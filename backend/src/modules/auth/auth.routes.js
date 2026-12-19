// Auth routes: register/login/logout plus self-service profile endpoints.
// Credential endpoints get the strict authLimiter to slow brute-force attacks.
const express = require("express");
const controller = require("./auth.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { validate } = require("../../middlewares/validate.middleware");
const { authLimiter } = require("../../middlewares/ratelimiter.middleware");
const {
  registerValidation,
  loginValidation,
  updateProfileValidation,
  changePasswordValidation,
  requestPasswordResetValidation,
  resetPasswordValidation,
} = require("./auth.validation");
const router = express.Router();
router.post(
  "/register",
  authLimiter,
  validate(registerValidation),
  controller.register
);
router.post("/login", authLimiter, validate(loginValidation), controller.login);
router.post(
  "/forgot-password",
  authLimiter,
  validate(requestPasswordResetValidation),
  controller.requestPasswordReset
);
router.post(
  "/reset-password",
  authLimiter,
  validate(resetPasswordValidation),
  controller.resetPassword
);
router.post("/logout", controller.logout);
router.get("/me", authenticate, controller.me);
router.patch(
  "/me",
  authenticate,
  validate(updateProfileValidation),
  controller.updateMe
);
router.post(
  "/change-password",
  authenticate,
  authLimiter,
  validate(changePasswordValidation),
  controller.changePassword
);
module.exports = router;