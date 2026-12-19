// Checkout hooks: coupon validation, order creation, payment initiation.
// Order/payment mutations use persisted idempotency keys so a retried submit
// (double-click, reload) can't create duplicates or double-charge.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ordersApi } from "@/api/orders.api";
import { paymentsApi } from "@/api/payments.api";
import { couponsApi } from "@/api/coupons.api";
import { useIdempotencyKey } from "@/hooks/useIdempotencyKey";
import { showError } from "@/utils/errors";

// Preview a coupon code against the current cart (no order created yet)
export function useValidateCoupon() {
  return useMutation({
    mutationFn: (code) => couponsApi.validate(code),
    onError: (error) => showError(error, "Invalid coupon code"),
  });
}

// Places the order. The idempotency key persists across retries until
// success, then resets; on success, orders + cart caches are invalidated
// (cart is emptied server-side by order creation).
export function useCreateOrder() {
  const queryClient = useQueryClient();
  const { getKey, resetKey } = useIdempotencyKey("create-order");
  const mutation = useMutation({
    mutationFn: (payload) => ordersApi.create(payload, getKey()),
    onSuccess: (order) => {
      resetKey();
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      return order;
    },
    onError: (error) => showError(error, "Couldn't place order"),
  });
  return mutation;
}

// Starts an online payment for a placed order (separate idempotency key)
export function useInitiatePayment() {
  const { getKey, resetKey } = useIdempotencyKey("initiate-payment");
  return useMutation({
    mutationFn: (orderId) => paymentsApi.initiate(orderId, getKey()),
    onSuccess: () => resetKey(),
    onError: (error) => showError(error, "Couldn't initiate payment"),
  });
}

// Lists payment attempts for an order (used on the order-details page)
export function useOrderPayments(orderId, options = {}) {
  return useQuery({
    queryKey: ["payments", "order", orderId],
    queryFn: ({ signal }) => paymentsApi.listForOrder(orderId, { signal }),
    enabled: Boolean(orderId) && (options.enabled ?? true),
    ...options,
  });
}
