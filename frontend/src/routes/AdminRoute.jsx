// Route guard for the admin area. Requires: authenticated user -> admin role
// -> (optionally) a specific permission. Unauthenticated users see the login
// modal; non-admins go to "/"; missing permissions get an AccessDenied screen.
import { useEffect } from "react";
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import LazyAuthModal from "@/components/common/LazyAuthModal";
import PageLoader from "@/components/common/PageLoader";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/useAuth";
import { usePermissions } from "@/features/auth/usePermissions";
import { useUiStore } from "@/stores/ui.store";
// Shown when an admin lacks the required permission for this section
function AccessDenied() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-semibold">Access denied</h1>
      <p className="text-muted-foreground">
        You do not have permission to view this page.
      </p>
      <Link to="/admin" className="text-primary underline">
        Back to dashboard
      </Link>
    </div>
  );
}
// `permission` is optional — omit it for the top-level admin guard
export default function AdminRoute({ permission }) {
  const location = useLocation();
  const navigate = useNavigate();
  const openAuthModal = useUiStore((state) => state.openAuthModal);
  const { user, isAdmin, isLoading, isError, error } = useCurrentUser();
  const permissions = usePermissions();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  useEffect(() => {
    if (!permission && !isLoading && !isError && !user) {
      openAuthModal(() => navigate(returnTo, { replace: true }), "login");
    }
  }, [
    permission,
    isLoading,
    isError,
    user,
    openAuthModal,
    navigate,
    returnTo,
  ]);

  if (isLoading) return <PageLoader />;
  if (!user) {
    if (isError) throw error;
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-2xl font-semibold">Admin sign-in required</h1>
        <p className="text-muted-foreground">
          Log in with an authorized admin account to continue.
        </p>
        <Button onClick={() => openAuthModal()}>
          Log in
        </Button>
        <Link
          to={`/login?redirect=${encodeURIComponent(returnTo)}`}
          className="text-sm text-primary underline"
        >
          Use the full login page
        </Link>
        {!permission && <LazyAuthModal />}
      </div>
    );
  }
  if (!isAdmin) return <Navigate to="/" replace />;
  if (permission) {
    if (permissions.isLoading) return <PageLoader />;
    if (permissions.isError) throw permissions.error;
    if (!permissions.has(permission)) return <AccessDenied />;
  }
  return permission ? <Outlet /> : (
    <>
      <Outlet />
      <LazyAuthModal />
    </>
  );
}