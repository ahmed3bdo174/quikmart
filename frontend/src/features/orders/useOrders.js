// Customer order hooks: paginated list, single order detail, cancel.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ordersApi } from "@/api/orders.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query-key factories for order list/detail caches
export const ordersQueryKey = (params) => ["orders", params];
export const orderQueryKey = (id) => ["orders", "detail", id];

// Paginated order history; placeholderData keeps prior page during fetches
export function useOrders(params = {}, options = {}) {
  return useQuery({
    queryKey: ordersQueryKey(params),
    queryFn: ({ signal }) =>
      ordersApi.list({ limit: PAGE_SIZES.ORDERS, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Single order by id; disabled until an id is available
export function useOrder(id, options = {}) {
  return useQuery({
    queryKey: orderQueryKey(id),
    queryFn: ({ signal }) => ordersApi.get(id, { signal }),
    enabled: Boolean(id) && (options.enabled ?? true),
    ...options,
  });
}

// Cancel an order (only allowed in cancellable statuses server-side).
// Invalidates the list and patches the detail cache with the response.
export function useCancelOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ordersApi.cancel,
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      if (order?.id) {
        queryClient.setQueryData(orderQueryKey(order.id), order);
      }
      toast.success("Order cancelled");
    },
    onError: (error) => showError(error, "Couldn't cancel order"),
  });
}
