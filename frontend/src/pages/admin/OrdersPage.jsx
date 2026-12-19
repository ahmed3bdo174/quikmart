// Admin orders list: status-filtered, paginated table across all customers.
// Rows link to the admin order detail page for status management.
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import StatusBadge from "@/components/common/StatusBadge";
import { useAdminOrders } from "@/features/admin/orders/useAdminOrders";
import { formatPrice } from "@/utils/formatPrice";
import { pickList, pickTotal } from "@/lib/utils";
import { ORDER_STATUSES, ORDER_STATUS_META, PAGE_SIZES } from "@/utils/constants";

export default function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Status filter + page number live in the URL
  const status = searchParams.get("status") ?? "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const orders = useAdminOrders({ ...(status ? { status } : {}), page });
  const orderList = pickList(orders.data, "orders", "items");
  const total = pickTotal(orders.data);
  const totalPages = total != null ? Math.ceil(total / PAGE_SIZES.ADMIN_TABLE) : null;

  // Changing any filter resets to page 1; empty value removes the param
  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== "page") next.delete("page");
    setSearchParams(next);
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Orders | Admin</title>
      </Helmet>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Orders</h1>
        {/* Status filter dropdown */}
        <Select
          value={status}
          onChange={(e) => setParam("status", e.target.value)}
          className="w-48"
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_META[s]?.label ?? s}
            </option>
          ))}
        </Select>
      </div>

      {orders.isLoading ? (
        <PageLoader />
      ) : orders.isError ? (
        <ErrorState onRetry={() => orders.refetch()} />
      ) : orderList.length === 0 ? (
        <EmptyState title="No orders" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {orderList.map((order) => (
                  <tr key={order.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        #{order.orderNumber ?? order.id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {order.user?.name ?? order.customer?.name ?? order.customerName ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge type="order" status={order.status} />
                    </td>
                    <td className="px-4 py-3">
                      {order.paymentStatus ? (
                        <StatusBadge type="payment" status={order.paymentStatus} />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatPrice(order.total ?? order.grandTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages != null && totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" disabled={page <= 1} onClick={() => setParam("page", page - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button variant="outline" disabled={page >= totalPages} onClick={() => setParam("page", page + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
