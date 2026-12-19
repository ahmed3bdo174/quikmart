// Admin permission checks. Fetches the current admin's granted permissions
// once (only when the user isAdmin) and exposes has/hasAny/canGrant lookups.
// Used by AdminRoute guards and permission-gated UI.
import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/api/admin.api";
import { PERMISSIONS_QUERY_KEY } from "@/utils/constants";
import { useCurrentUser } from "./useauth";
export function usePermissions() {
  const { isAdmin } = useCurrentUser();
  const query = useQuery({
    queryKey: PERMISSIONS_QUERY_KEY,
    queryFn: ({ signal }) => adminApi.myPermissions({ signal }),
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
  });
  // Index permissions by code for O(1) lookups
  const byCode = useMemo(
    () => new Map((query.data ?? []).map((item) => [item.code, item])),
    [query.data]
  );
  // has: does the admin hold this permission at all?
  const has = useCallback((code) => byCode.has(code), [byCode]);
  // hasAny: does the admin hold at least one of these?
  const hasAny = useCallback((codes) => codes.some((code) => byCode.has(code)), [byCode]);
  // canGrant: may the admin grant this permission to other admins?
  const canGrant = useCallback((code) => byCode.get(code)?.canGrant === true, [byCode]);
  return {
    permissions: query.data ?? [],
    has,
    hasAny,
    canGrant,
    isLoading: isAdmin && query.isPending,
    isError: isAdmin && query.isError,
    error: query.error,
  };
}