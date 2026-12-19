// Cart data hooks. Cart mutations all return the full updated cart from the
// API, which is written straight into the query cache — no refetch needed.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cartApi } from "@/api/cart.api";
import { showError } from "@/utils/errors";

// Shared cache key for the single cart object
export const CART_QUERY_KEY = ["cart"];

// Fetches the current user's cart. Options pass through to useQuery (e.g.
// `enabled` so the cart drawer only fetches when opened).
export function useCart(options = {}) {
  return useQuery({
    queryKey: CART_QUERY_KEY,
    queryFn: ({ signal }) => cartApi.get({ signal }),
    ...options,
  });
}

// Shared mutation factory: on success, replace the cached cart with the
// server's response and optionally toast; on error, show a standardized toast
const useCartMutation = (mutationFn, { successMessage, fallback } = {}) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (cart) => {
      queryClient.setQueryData(CART_QUERY_KEY, cart);
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, fallback),
  });
};

// Add a product/variant to the cart
export function useAddToCart() {
  return useCartMutation(cartApi.addItem, {
    successMessage: "Added to cart",
    fallback: "Couldn't add item to cart",
  });
}

// Change a line item's quantity
export function useUpdateCartItem() {
  return useCartMutation(
    ({ itemId, quantity }) => cartApi.updateItem(itemId, quantity),
    { fallback: "Couldn't update cart" }
  );
}

// Remove a single line item
export function useRemoveCartItem() {
  return useCartMutation(cartApi.removeItem, {
    successMessage: "Removed from cart",
    fallback: "Couldn't remove item",
  });
}

// Empty the whole cart
export function useClearCart() {
  return useCartMutation(cartApi.clear, {
    successMessage: "Cart cleared",
    fallback: "Couldn't clear cart",
  });
}
