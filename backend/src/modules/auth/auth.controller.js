// Thin HTTP layer for auth. On successful login/register the JWT is set as an
// httpOnly cookie; logout simply clears it.
const asyncHandler = require("../../utils/asyncHandler");
const { setAuthCookie, clearAuthCookie } = require("../../utils/cookies");
const authService = require("./auth.service");
const register = asyncHandler(async (req, res) => {
  const { user, token } = await authService.register(req.body);
  setAuthCookie(res, token);
  res.status(201).json({ status: "success", data: { user } });
});
const login = asyncHandler(async (req, res) => {
  const { user, token } = await authService.login(req.body);
  setAuthCookie(res, token);
  res.json({ status: "success", data: { user } });
});
const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});
const me = asyncHandler(async (req, res) => {
  const user = await authService.getProfile(req.user.id);
  res.json({ status: "success", data: { user } });
});
const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body);
  res.json({ status: "success", data: { user } });
});
const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user.id, req.body);
  res.json({ status: "success", message: "Password updated successfully" });
});
const requestPasswordReset = asyncHandler(async (req, res) => {
  await authService.requestPasswordReset(req.body);
  res.status(202).json({
    status: "success",
    message: "If the email is registered, a verification code will be sent.",
  });
});
const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);
  clearAuthCookie(res);
  res.json({
    status: "success",
    message: "Password reset successfully. Please sign in.",
  });
});
module.exports = {
  register,
  login,
  logout,
  me,
  updateMe,
  changePassword,
  requestPasswordReset,
  resetPassword,
};