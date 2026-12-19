// Thin HTTP layer for shipments.
const asyncHandler = require("../../utils/asyncHandler");
const shipmentsService = require("./shipments.service");
const list = asyncHandler(async (req, res) => {
  const result = await shipmentsService.list(req.query);
  res.json({ status: "success", data: result });
});
const getOne = asyncHandler(async (req, res) => {
  const shipment = await shipmentsService.getById(req.params.id);
  res.json({ status: "success", data: { shipment } });
});
const create = asyncHandler(async (req, res) => {
  const shipment = await shipmentsService.create(req.body);
  res.status(201).json({ status: "success", data: { shipment } });
});
const updateDetails = asyncHandler(async (req, res) => {
  const shipment = await shipmentsService.updateDetails(
    req.params.id,
    req.body
  );
  res.json({ status: "success", data: { shipment } });
});
const updateStatus = asyncHandler(async (req, res) => {
  const shipment = await shipmentsService.updateStatus(
    req.params.id,
    req.body.status
  );
  res.json({ status: "success", data: { shipment } });
});
const getForOrder = asyncHandler(async (req, res) => {
  const shipment = await shipmentsService.getForCustomerOrder(
    req.user.id,
    req.params.orderId
  );
  res.json({ status: "success", data: { shipment } });
});
module.exports = {
  list,
  getOne,
  create,
  updateDetails,
  updateStatus,
  getForOrder,
};