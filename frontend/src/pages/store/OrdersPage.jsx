// Customer "My orders" page: paginated order history as clickable cards
// linking to each order's detail page.
import { Link } from "react-router-dom";
import Seo from "@/components/common/Seo";
import { Card, CardContent } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import StatusBadge from "@/components/common/StatusBadge";
import { useOrders } from "@/features/orders/useOrders";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";

export default function OrdersPage() {
  const orders = useOrders();
  // Normalize the response shape — API may return { orders } or { items }
  const orderList = pickList(orders.data, "orders", "items");

  return (
    <div className="flex flex-col gap-6">
      <Seo title="My orders" noindex />
      <h1 className="text-2xl font-bold">My orders</h1>

      {/* Loading -> error -> empty -> list states */}
      {orders.isLoading ? (
        <PageLoader />
      ) : orders.isError ? (
        <ErrorState onRetry={() => orders.refetch()} />
      ) : orderList.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="When you place an order it will show up here."
          actionLabel="Start shopping"
          actionTo="/products"
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {orderList.map((order) => (
            <li key={order.id}>
              <Link to={`/orders/${order.id}`}>
                <Card className="transition-shadow hover:shadow-md">
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">
                        Order #{order.orderNumber ?? order.id}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {order.createdAt
                          ? new Date(order.createdAt).toLocaleDateString()
                          : ""}
                        {order.itemCount != null && ` · ${order.itemCount} items`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge type="order" status={order.status} />
                      <span className="font-semibold">
                        {formatPrice(order.total ?? order.grandTotal)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
