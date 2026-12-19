// Admin permission-management hooks: the permission catalog, per-admin
// granted permissions, and grant/revoke mutations.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminApi } from "@/api/admin.api";
import { showError } from "@/utils/errors";

// Cache key for the full permission catalog (rarely changes)
export const allPermissionsQueryKey = ["admin", "permissions", "catalog"];

// Fetches every permission the system knows about
export function useAllPermissions(options = {}) {
  return useQuery({
    queryKey: allPermissionsQueryKey,
    queryFn: ({ signal }) => adminApi.listPermissions({ signal }),
    ...options,
  });
}

// Fetches the permissions granted to a specific admin user
export function useAdminPermissions(userId, options = {}) {
  return useQuery({
    queryKey: ["admin", "permissions", "user", userId],
    queryFn: ({ signal }) => adminApi.getAdminPermissions(userId, { signal }),
    enabled: Boolean(userId) && (options.enabled ?? true),
    ...options,
  });
}

// Shared mutation factory: invalidates that user's permission list on
// success. variables.userId comes from the mutation's arguments.
const usePermissionMutation = (mutationFn, successMessage) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["admin", "permissions", "user", variables.userId],
      });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't update permissions"),
  });
};

// Grant a permission to an admin ({ userId, permissionCode, canGrant })
export const useGrantPermission = () =>
  usePermissionMutation(adminApi.grant, "Permission granted");

// Revoke a permission from an admin ({ userId, code })
export const useRevokePermission = () =>
  usePermissionMutation(adminApi.revoke, "Permission revoked");
