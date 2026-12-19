// Route guard for customer-only pages (checkout, orders, wishlist, account).
// Opens the auth modal for anonymous users and preserves the attempted URL.
import { useEffect } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import PageLoader from "@/components/common/PageLoader";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/useAuth";
import { useUiStore } from "@/stores/ui.store";
export default function ProtectedRoute() {
  const location = useLocation();
  const navigate = useNavigate();
  const openAuthModal = useUiStore((state) => state.openAuthModal);
  const { user, isLoading, isError, error } = useCurrentUser();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  useEffect(() => {
    if (!isLoading && !isError && !user) {
      openAuthModal(() => navigate(returnTo, { replace: true }), "login");
    }
  }, [isLoading, isError, user, openAuthModal, navigate, returnTo]);

  // Wait for the auth query before deciding — avoids redirect flashes
  if (isLoading) return <PageLoader />;
  if (!user) {
    // Auth query failed for a non-401 reason: bubble to the route error boundary
    if (isError) throw error;
    return (
      <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-2xl font-semibold">Sign in required</h1>
        <p className="text-muted-foreground">
          Log in or create an account to continue.
        </p>
        <Button onClick={() => openAuthModal()}>
          Log in or sign up
        </Button>
        <Link
          to={`/login?redirect=${encodeURIComponent(returnTo)}`}
          className="text-sm text-primary underline"
        >
          Use the full login page
        </Link>
      </div>
    );
  }
  return <Outlet />;
}