// Admin order-management hooks: list, detail, and status transitions.
// Status updates invalidate both admin and customer order caches since the
// same order appears in both.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ordersApi } from "@/api/orders.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query-key factories for admin order list/detail caches
export const adminOrdersQueryKey = (params) => ["admin", "orders", params];
export const adminOrderQueryKey = (id) => ["admin", "orders", "detail", id];

// Paginated admin order list (all customers, all statuses)
export function useAdminOrders(params = {}, options = {}) {
  return useQuery({
    queryKey: adminOrdersQueryKey(params),
    queryFn: ({ signal }) =>
      ordersApi.adminList({ limit: PAGE_SIZES.ADMIN_TABLE, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Single order detail for the admin view
export function useAdminOrder(id, options = {}) {
  return useQuery({
    queryKey: adminOrderQueryKey(id),
    queryFn: ({ signal }) => ordersApi.adminGet(id, { signal }),
    enabled: Boolean(id) && (options.enabled ?? true),
    ...options,
  });
}

// Advance an order's status ({ id, status }). Invalidates admin + customer
// order caches and patches the admin detail cache with the response.
export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => ordersApi.adminUpdateStatus(id, status),
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      if (order?.id) {
        queryClient.setQueryData(adminOrderQueryKey(order.id), order);
      }
      toast.success("Order status updated");
    },
    onError: (error) => showError(error, "Couldn't update order status"),
  });
}
