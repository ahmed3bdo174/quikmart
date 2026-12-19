// Admin order detail: full order view plus a status-transition dropdown
// limited to statuses the backend allows from the current state.
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import StatusBadge from "@/components/common/StatusBadge";
import { useAdminOrder, useUpdateOrderStatus } from "@/features/admin/orders/useAdminOrders";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";
import {
  ORDER_STATUSES,
  ORDER_STATUS_META,
  ORDER_STATUS_TRANSITIONS,
  PAYMENT_METHOD_LABELS,
} from "@/utils/constants";

export default function OrderDetailsPage() {
  const { id } = useParams();
  const order = useAdminOrder(id);
  const updateStatus = useUpdateOrderStatus();
  // Pending selection in the status dropdown (cleared after update)
  const [status, setStatus] = useState("");

  const data = order.data;
  const items = pickList(data?.items ?? data?.orderItems, "items", "orderItems");
  // Valid next statuses per ORDER_STATUS_TRANSITIONS; falls back to all
  // statuses for terminal/unknown states
  const allowedTransitions = ORDER_STATUS_TRANSITIONS[data?.status] ?? [];

  if (order.isLoading) return <PageLoader />;
  if (order.isError)
    return <ErrorState onRetry={() => order.refetch()} />;
  if (!data) return <EmptyState title="Order not found" />;

  // Normalized shipping address (field names vary by API version)
  const address = data.shippingAddress ?? data.address;

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Order #{data.orderNumber ?? data.id} | Admin</title>
      </Helmet>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            Order #{data.orderNumber ?? data.id}
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.user?.name ?? data.customer?.name ?? ""}
            {data.user?.email ? ` · ${data.user.email}` : ""}
            {" · "}
            {data.createdAt ? new Date(data.createdAt).toLocaleString() : ""}
          </p>
        </div>
        <StatusBadge type="order" status={data.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {items.map((item, index) => (
                <li key={item.id ?? index} className="flex justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {item.product?.name ?? item.name ?? "Item"}
                    </p>
                    <p className="text-muted-foreground">
                      {item.variant?.name ? `${item.variant.name} · ` : ""}
                      Qty {item.quantity}
                      {item.sku ? ` · ${item.sku}` : ""}
                    </p>
                  </div>
                  <span className="font-medium">
                    {formatPrice(item.lineTotal ?? item.total)}
                  </span>
                </li>
              ))}
            </ul>
            {data.customerNotes && (
              <p className="mt-4 rounded-lg bg-muted p-3 text-sm">
                <span className="font-medium">Customer notes: </span>
                {data.customerNotes}
              </p>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          {/* Status update card — dropdown offers only legal transitions */}
          <Card>
            <CardHeader>
              <CardTitle>Update status</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                aria-label="New order status"
              >
                <option value="">Select status…</option>
                {/* When no transitions exist (terminal status), show all
                    statuses as a fallback rather than an empty dropdown */}
                {(allowedTransitions.length > 0 ? allowedTransitions : ORDER_STATUSES).map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_META[s]?.label ?? s}
                  </option>
                ))}
              </Select>
              <Button
                disabled={!status || updateStatus.isPending}
                onClick={() =>
                  updateStatus.mutate(
                    { id: data.id, status },
                    { onSuccess: () => setStatus("") }
                  )
                }
              >
                {updateStatus.isPending ? "Updating…" : "Update status"}
              </Button>
            </CardContent>
          </Card>

          {/* Price breakdown — zero/null rows hidden */}
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {[
                ["Subtotal", data.subtotal],
                ["Discount", data.discount],
                ["Shipping", data.shippingCost ?? data.shipping],
                ["Tax", data.tax],
              ]
                .filter(([, v]) => v != null && Number(v) !== 0)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-muted-foreground">{label}</span>
                    <span>{formatPrice(value)}</span>
                  </div>
                ))}
              <div className="flex justify-between border-t pt-2 font-semibold">
                <span>Total</span>
                <span>{formatPrice(data.total ?? data.grandTotal)}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-muted-foreground">Payment</span>
                <span>
                  {PAYMENT_METHOD_LABELS[data.paymentMethod] ?? data.paymentMethod ?? "—"}
                </span>
              </div>
              {data.paymentStatus && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payment status</span>
                  <StatusBadge type="payment" status={data.paymentStatus} />
                </div>
              )}
              {data.coupon && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Coupon</span>
                  <span>{data.coupon.code ?? data.coupon}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {address && (
            <Card>
              <CardHeader>
                <CardTitle>Shipping address</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                <p className="font-medium text-foreground">
                  {address.recipientName ?? address.fullName ?? address.name}
                </p>
                <p>{address.phone}</p>
                <p>{address.line1}</p>
                {address.line2 && <p>{address.line2}</p>}
                <p>
                  {[address.city, address.governorate, address.postalCode]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <p className="text-sm">
        <Link to="/admin/orders" className="text-primary underline">
          ← Back to orders
        </Link>
      </p>
    </div>
  );
}
