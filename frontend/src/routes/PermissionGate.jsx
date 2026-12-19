// Conditional render wrapper for permission-gated UI (buttons, menu items).
// Unlike AdminRoute (which redirects), this just hides/shows children.
// Props: permission (single code), anyOf (array — passes if ANY match),
// requireGrant (check canGrant instead of has), fallback (rendered when denied).
import { usePermissions } from "@/features/auth/usePermissions";
export default function PermissionGate({
  permission,
  anyOf,
  requireGrant = false,
  fallback = null,
  children,
}) {
  const { hasAny, canGrant, isLoading } = usePermissions();
  // Renders nothing while permissions load to avoid flashing gated UI
  if (isLoading) return null;
  const codes = anyOf ?? (permission ? [permission] : []);
  // No codes configured = ungated, always render children
  if (codes.length === 0) return children;
  const allowed = requireGrant ? codes.some(canGrant) : hasAny(codes);
  return allowed ? children : fallback;
}