// Admin coupon management hooks: paginated list plus create/update/delete.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { couponsApi } from "@/api/coupons.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query key for the admin coupon list under given params
export const adminCouponsQueryKey = (params) => ["admin", "coupons", params];

// Paginated admin coupon list
export function useAdminCoupons(params = {}, options = {}) {
  return useQuery({
    queryKey: adminCouponsQueryKey(params),
    queryFn: ({ signal }) =>
      couponsApi.list({ limit: PAGE_SIZES.ADMIN_TABLE, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Shared mutation factory: invalidate admin coupon list on success
const useCouponMutation = (mutationFn, successMessage) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] });
      queryClient.invalidateQueries({ queryKey: ["public-offers"] });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't save coupon"),
  });
};

// Create a coupon
export const useCreateCoupon = () =>
  useCouponMutation(couponsApi.create, "Coupon created");

// Update a coupon ({ id, payload })
export const useUpdateCoupon = () =>
  useCouponMutation(
    ({ id, payload }) => couponsApi.update(id, payload),
    "Coupon updated"
  );

// Delete a coupon by id
export const useDeleteCoupon = () =>
  useCouponMutation(couponsApi.remove, "Coupon deleted");
