// Product review hooks: paginated list per product plus create/update/delete
// mutations. Mutations invalidate both the reviews list and the product
// caches (rating aggregates live on the product).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { reviewsApi } from "@/api/reviews.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query key for a product's review list under given params
export const productReviewsQueryKey = (productId, params) => [
  "reviews",
  productId,
  params,
];

// Paginated reviews for one product; disabled until productId exists
export function useProductReviews(productId, params = {}, options = {}) {
  return useQuery({
    queryKey: productReviewsQueryKey(productId, params),
    queryFn: ({ signal }) =>
      reviewsApi.listForProduct(
        productId,
        { limit: PAGE_SIZES.REVIEWS, ...params },
        { signal }
      ),
    enabled: Boolean(productId) && (options.enabled ?? true),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Shared mutation factory: invalidates the product's reviews AND all product
// queries (so ratingAvg/ratingCount refresh), then toasts
const useReviewMutation = (mutationFn, { invalidateProductId, successMessage }) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews", invalidateProductId] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't save review"),
  });
};

// Submit a new review (server enforces verified-purchase + one-per-user)
export function useCreateReview(productId) {
  return useReviewMutation(
    (payload) => reviewsApi.create(productId, payload),
    { invalidateProductId: productId, successMessage: "Review submitted" }
  );
}

// Edit own review ({ id, payload })
export function useUpdateReview(productId) {
  return useReviewMutation(
    ({ id, payload }) => reviewsApi.update(id, payload),
    { invalidateProductId: productId, successMessage: "Review updated" }
  );
}

// Delete a review (owner or moderator)
export function useDeleteReview(productId) {
  return useReviewMutation(
    (id) => reviewsApi.remove(id),
    { invalidateProductId: productId, successMessage: "Review deleted" }
  );
}
