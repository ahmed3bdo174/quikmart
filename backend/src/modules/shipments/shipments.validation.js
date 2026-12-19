// Zod schemas for shipment payloads. SHIPMENT_STATUSES mirrors the DB enum
// and the TRANSITIONS map in the service.
const { z } = require("zod");
const { uuid } = require("../../utils/uuid");
const SHIPMENT_STATUSES = [
  "pending",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "returned",
];
const carrierName = z.string().trim().min(1).max(100);
const trackingNumber = z.string().trim().min(1).max(120);
const idParams = z.object({ id: uuid("Invalid shipment id") });
const orderParams = z.object({ orderId: uuid("Invalid order id") });
const createShipmentValidation = {
  body: z.object({
    orderId: uuid("Invalid order id"),
    carrierName: carrierName.optional(),
    trackingNumber: trackingNumber.optional(),
  }),
};
const listShipmentsValidation = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(SHIPMENT_STATUSES).optional(),
    search: z.string().trim().min(1).max(100).optional(),
  }),
};
const shipmentIdValidation = { params: idParams };
const updateShipmentValidation = {
  params: idParams,
  body: z
    .object({
      carrierName: carrierName.nullable().optional(),
      trackingNumber: trackingNumber.nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field is required",
    }),
};
const updateShipmentStatusValidation = {
  params: idParams,
  body: z.object({ status: z.enum(SHIPMENT_STATUSES) }),
};
const orderShipmentValidation = { params: orderParams };
module.exports = {
  createShipmentValidation,
  listShipmentsValidation,
  shipmentIdValidation,
  updateShipmentValidation,
  updateShipmentStatusValidation,
  orderShipmentValidation,
};