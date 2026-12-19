// Customer order-detail page: items list, price breakdown, payment/shipping
// status, address, and a cancel button (only in cancellable statuses).
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect } from "react";
import { toast } from "sonner";
import Seo from "@/components/common/Seo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import StatusBadge from "@/components/common/StatusBadge";
import { useOrder, useCancelOrder } from "@/features/orders/useOrders";
import { useInitiatePayment } from "@/features/checkout/useCheckout";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";
import { CUSTOMER_CANCELLABLE_STATUSES, PAYMENT_METHOD_LABELS } from "@/utils/constants";

export default function OrderDetailsPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const order = useOrder(id);
  const cancelOrder = useCancelOrder();
  const initiatePayment = useInitiatePayment();

  const data = order.data;
  // Normalize line items and shipping address field names across API shapes
  const items = pickList(data?.items ?? data?.orderItems, "items", "orderItems");
  const address = data?.shippingAddress ?? data?.address;
  // Cancel button only shows for statuses the backend allows cancelling
  const canCancel = CUSTOMER_CANCELLABLE_STATUSES.includes(data?.status);
  
  // Check if order is unpaid online payment
  const isOnlinePayment = data?.paymentMethod === "online";
  const isUnpaid = data?.paymentStatus !== "paid";
  const canPay = isOnlinePayment && isUnpaid && data?.status === "pending";

  // Handle payment success/cancelled from Stripe redirect
  useEffect(() => {
    const paymentStatus = searchParams.get("payment");
    if (paymentStatus === "success") {
      toast.success("Payment successful!");
      // Refresh order data to show updated payment status
      order.refetch();
      // Remove query param
      searchParams.delete("payment");
      setSearchParams(searchParams, { replace: true });
    } else if (paymentStatus === "cancelled") {
      toast.info("Payment was cancelled");
      searchParams.delete("payment");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, order]);

  const handlePayNow = () => {
    initiatePayment.mutate(id, {
      onSuccess: (payment) => {
        if (payment.checkoutUrl) {
          window.location.href = payment.checkoutUrl;
        } else {
          toast.error("Payment gateway not available");
        }
      },
    });
  };

  if (order.isLoading) return <PageLoader />;
  if (order.isError)
    return <ErrorState onRetry={() => order.refetch()} />;
  if (!data) return <EmptyState title="Order not found" />;

  return (
    <div className="flex flex-col gap-6">
      <Seo title={`Order ${data.orderNumber ?? data.id}`} noindex />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            Order #{data.orderNumber ?? data.id}
          </h1>
          <p className="text-sm text-muted-foreground">
            Placed {data.createdAt ? new Date(data.createdAt).toLocaleString() : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge type="order" status={data.status} />
          {canCancel && (
            // Confirm-free cancel — the mutation's toast reports the result
            <Button
              variant="destructive"
              size="sm"
              onClick={() => cancelOrder.mutate(data.id)}
              disabled={cancelOrder.isPending}
            >
              Cancel order
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {items.map((item, index) => (
                <li key={item.id ?? index} className="flex items-center gap-4 py-3 text-sm">
                  <Link
                    to={`/products/${item.slug ?? item.productId ?? ""}`}
                    className="size-16 shrink-0 overflow-hidden rounded-lg bg-muted"
                  >
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} className="size-full object-cover" />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                        No image
                      </div>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/products/${item.slug ?? item.productId ?? ""}`}
                      className="font-medium hover:underline"
                    >
                      {item.title ?? item.name ?? "Item"}
                    </Link>
                    <p className="text-muted-foreground">
                      {item.sku ? `SKU: ${item.sku} · ` : ""}
                      Qty {item.quantity}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-medium">{formatPrice(item.lineTotal ?? item.total)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatPrice(item.unitPrice ?? item.price)} each
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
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
              {canPay && (
                <Button
                  className="mt-4 w-full"
                  onClick={handlePayNow}
                  disabled={initiatePayment.isPending}
                >
                  {initiatePayment.isPending ? "Redirecting..." : "Pay now"}
                </Button>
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

          {data.shipment && (
            <Card>
              <CardHeader>
                <CardTitle>Shipment</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {data.shipment.trackingNumber ?? data.shipment.carrier ?? "Shipment"}
                </span>
                <StatusBadge type="shipment" status={data.shipment.status} />
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <p className="text-sm">
        <Link to="/orders" className="text-primary underline">
          ← Back to orders
        </Link>
      </p>
    </div>
  );
}
