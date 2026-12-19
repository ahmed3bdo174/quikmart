// Settings hooks: public settings for checkout, admin settings for configuration
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { settingsApi } from "@/api/settings.api";
import { showError } from "@/utils/errors";

// Public settings query (no auth required)
export function usePublicSettings() {
  return useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => settingsApi.getPublic(),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

// Admin settings query (requires admin auth)
export function useAdminSettings() {
  return useQuery({
    queryKey: ["settings", "admin"],
    queryFn: () => settingsApi.getAll(),
    staleTime: 60 * 1000, // 1 minute
  });
}

// Update single setting mutation
export function useUpdateSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }) => settingsApi.update(key, value),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Setting updated");
    },
    onError: (error) => showError(error, "Couldn't update setting"),
  });
}

// Update multiple settings mutation
export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings) => settingsApi.updateMany(settings),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Settings updated");
    },
    onError: (error) => showError(error, "Couldn't update settings"),
  });
}
