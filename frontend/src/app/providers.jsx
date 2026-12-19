// Root provider tree: React Query, helmet (page <title>), and the toast
// system. Also wires the global 401 handler so expired sessions clear auth
// state and the router guards redirect to login.
import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "./queryClient";
import { setUnauthorizedHandler } from "@/api/client";
import { AUTH_QUERY_KEY } from "@/utils/constants";
import { useUiStore } from "@/stores/ui.store";

export default function Providers({ children }) {
  useEffect(() => {
    // Any protected API 401 clears the session and opens the login modal.
    setUnauthorizedHandler(() => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      useUiStore.getState().openAuthModal(null, "login");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster richColors position="top-center" />
      </QueryClientProvider>
    </HelmetProvider>
  );
}
