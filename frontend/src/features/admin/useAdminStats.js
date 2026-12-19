// Admin dashboard stats hook: aggregate totals, 30-day revenue series,
// order counts by status, and top-selling products. Cached for a minute
// since it only changes as orders/products change.
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/api/admin.api";

// Shared cache key so mutations elsewhere can invalidate dashboard stats
export const adminStatsQueryKey = ["admin", "stats"];

export function useAdminStats(options = {}) {
  return useQuery({
    queryKey: adminStatsQueryKey,
    queryFn: ({ signal }) => adminApi.stats({ signal }),
    staleTime: 60_000,
    ...options,
  });
}
