// Renders an order/shipment/payment status as a colored badge. Status ->
// label/variant mapping lives in utils/constants; unknown statuses fall back
// to an outline badge showing the raw status text.
import { Badge } from "@/components/ui/badge";
import {
  ORDER_STATUS_META,
  SHIPMENT_STATUS_META,
  PAYMENT_STATUS_META,
} from "@/utils/constants";

// `type` selects which status domain's metadata to use
const META = {
  order: ORDER_STATUS_META,
  shipment: SHIPMENT_STATUS_META,
  payment: PAYMENT_STATUS_META,
};

export default function StatusBadge({ type = "order", status }) {
  const meta = META[type]?.[status] ?? { label: status ?? "—", variant: "outline" };
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
