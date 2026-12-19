// Thin HTTP layer for admin user management.
const asyncHandler = require("../../utils/asyncHandler");
const usersService = require("./users.service");
const list = asyncHandler(async (req, res) => {
  const result = await usersService.list(req.query);
  res.json({ status: "success", data: result });
});
const getOne = asyncHandler(async (req, res) => {
  const user = await usersService.getById(req.params.id);
  res.json({ status: "success", data: { user } });
});
const update = asyncHandler(async (req, res) => {
  const user = await usersService.update(req.user.id, req.params.id, req.body);
  res.json({ status: "success", data: { user } });
});
module.exports = { list, getOne, update };