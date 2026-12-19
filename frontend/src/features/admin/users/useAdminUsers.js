// Admin user-management hooks: paginated list, detail with stats, and
// role/status updates. Updates also invalidate the auth cache since the
// current admin's own permissions could be affected.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { usersApi } from "@/api/users.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query-key factories for admin user list/detail caches
export const adminUsersQueryKey = (params) => ["admin", "users", params];
export const adminUserQueryKey = (id) => ["admin", "users", "detail", id];

// Paginated admin user list (search/role/isActive filters via params)
export function useAdminUsers(params = {}, options = {}) {
  return useQuery({
    queryKey: adminUsersQueryKey(params),
    queryFn: ({ signal }) =>
      usersApi.list({ limit: PAGE_SIZES.ADMIN_TABLE, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Single user detail including order stats and (for admins) permissions
export function useAdminUser(id, options = {}) {
  return useQuery({
    queryKey: adminUserQueryKey(id),
    queryFn: ({ signal }) => usersApi.get(id, { signal }),
    enabled: Boolean(id) && (options.enabled ?? true),
    ...options,
  });
}

// Update a user's role/isActive ({ id, payload }). Invalidates user lists
// and auth state, then patches the detail cache with the response.
export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => usersApi.update(id, payload),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      queryClient.invalidateQueries({ queryKey: ["auth"] });
      if (user?.id) queryClient.setQueryData(adminUserQueryKey(user.id), user);
      toast.success("User updated");
    },
    onError: (error) => showError(error, "Couldn't update user"),
  });
}
