import { useQuery } from "@tanstack/react-query";
import { couponsApi } from "@/api/coupons.api";

export const publicOffersQueryKey = ["public-offers"];

export function usePublicOffers(options = {}) {
  return useQuery({
    queryKey: publicOffersQueryKey,
    queryFn: ({ signal }) => couponsApi.listPublicOffers({ signal }),
    staleTime: 30_000,
    refetchInterval: 60_000,
    ...options,
  });
}
