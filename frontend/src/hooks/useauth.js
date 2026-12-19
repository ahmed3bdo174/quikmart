// Auth hooks. useCurrentUser() fetches /auth/me into the shared query cache;
// useAuth() layers login/register/logout/profile/password mutations on top.
// The auth cookie is httpOnly — the server is the source of truth, so "user"
// is just cached server state.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/api/auth.api";
import { AUTH_QUERY_KEY, ROLES } from "@/utils/constants";
import { hasStatus } from "@/utils/errors";
const AUTH_STALE_TIME = 5 * 60 * 1000;
// Treats 401 as "logged out" (null) rather than a query error; other failures
// propagate so callers can show an error state
const fetchCurrentUser = async ({ signal }) => {
  try {
    return await authApi.me({ signal });
  } catch (error) {
    if (hasStatus(error, 401)) return null;
    throw error;
  }
};
// Current session: user object plus derived isAuthenticated/isAdmin flags
export function useCurrentUser() {
  const query = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentUser,
    staleTime: AUTH_STALE_TIME,
  });
  const user = query.data ?? null;
  return {
    user,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === ROLES.ADMIN,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
// Full auth API: current user query + session mutations
export function useAuth() {
  const queryClient = useQueryClient();
  const current = useCurrentUser();
  // Starting a session clears ALL cached queries (they may contain
  // user-specific data) then seeds the fresh user into the auth key
  const startSession = (user) => {
    queryClient.clear();
    queryClient.setQueryData(AUTH_QUERY_KEY, user);
  };
  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: startSession,
  });
  const register = useMutation({
    mutationFn: authApi.register,
    onSuccess: startSession,
  });
  const logout = useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => startSession(null),
  });
  const updateProfile = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: (user) => queryClient.setQueryData(AUTH_QUERY_KEY, user),
  });
  const changePassword = useMutation({
    mutationFn: authApi.changePassword,
  });
  return { ...current, login, register, logout, updateProfile, changePassword };
}