// Wishlist hooks: list plus add/remove mutations that invalidate the list.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { wishlistApi } from "@/api/wishlist.api";
import { showError } from "@/utils/errors";

// Shared cache key for the wishlist
export const WISHLIST_QUERY_KEY = ["wishlist"];

// Fetches the user's wishlist items
export function useWishlist(options = {}) {
  return useQuery({
    queryKey: WISHLIST_QUERY_KEY,
    queryFn: ({ signal }) => wishlistApi.list({ signal }),
    ...options,
  });
}

// Add a product/variant to the wishlist
export function useAddToWishlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: wishlistApi.add,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WISHLIST_QUERY_KEY });
      toast.success("Added to wishlist");
    },
    onError: (error) => showError(error, "Couldn't add to wishlist"),
  });
}

// Remove an item by wishlist item id
export function useRemoveFromWishlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: wishlistApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WISHLIST_QUERY_KEY });
      toast.success("Removed from wishlist");
    },
    onError: (error) => showError(error, "Couldn't remove from wishlist"),
  });
}
