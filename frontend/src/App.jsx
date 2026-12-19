// Root component: wraps the router in the global Providers (React Query,
// react-helmet-async, sonner toasts, 401 handler).
import { RouterProvider } from "react-router-dom";
import Providers from "@/app/providers";
import { router } from "@/app/router";

export default function App() {
  return (
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  );
}
