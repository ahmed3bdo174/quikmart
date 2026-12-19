// Thin HTTP layer for addresses: delegates to the service and shapes the
// JSON response envelope ({ status, data }).
const asyncHandler = require("../../utils/asyncHandler");
const addressesService = require("./addresses.service");
const list = asyncHandler(async (req, res) => {
  const addresses = await addressesService.list(req.user.id);
  res.json({ status: "success", data: { addresses } });
});
const getOne = asyncHandler(async (req, res) => {
  const address = await addressesService.getById(req.user.id, req.params.id);
  res.json({ status: "success", data: { address } });
});
const create = asyncHandler(async (req, res) => {
  const address = await addressesService.create(req.user.id, req.body);
  res.status(201).json({ status: "success", data: { address } });
});
const update = asyncHandler(async (req, res) => {
  const address = await addressesService.update(
    req.user.id,
    req.params.id,
    req.body
  );
  res.json({ status: "success", data: { address } });
});
const setDefault = asyncHandler(async (req, res) => {
  const address = await addressesService.setDefault(
    req.user.id,
    req.params.id
  );
  res.json({ status: "success", data: { address } });
});
const remove = asyncHandler(async (req, res) => {
  await addressesService.remove(req.user.id, req.params.id);
  res.status(204).end();
});
module.exports = { list, getOne, create, update, setDefault, remove };