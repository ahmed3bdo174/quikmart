// Admin panel shell: collapsible sidebar with permission-filtered nav,
// user card + logout at the bottom, and the routed <Outlet /> in the main
// area. Sidebar collapse state persists via the ui store.
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  LayoutDashboard,
  Package,
  FolderTree,
  ShoppingBag,
  Truck,
  Ticket,
  Users,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import PageLoader from "@/components/common/PageLoader";
import { useAuth } from "@/features/auth/useAuth";
import { usePermissions } from "@/features/auth/usePermissions";
import { useUiStore } from "@/stores/ui.store";
import { PERMISSIONS } from "@/utils/constants";
import { cn } from "@/lib/utils";

// Sidebar entries; items with `permission` are hidden unless the admin
// holds that permission. Permissions page itself is visible to all admins.
const NAV_ITEMS = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  {
    to: "/admin/products",
    label: "Products",
    icon: Package,
    permission: PERMISSIONS.PRODUCTS_MANAGE,
  },
  {
    to: "/admin/categories",
    label: "Categories",
    icon: FolderTree,
    permission: PERMISSIONS.PRODUCTS_MANAGE,
  },
  {
    to: "/admin/orders",
    label: "Orders",
    icon: ShoppingBag,
    permission: PERMISSIONS.ORDERS_MANAGE,
  },
  {
    to: "/admin/shipments",
    label: "Shipments",
    icon: Truck,
    permission: PERMISSIONS.ORDERS_MANAGE,
  },
  {
    to: "/admin/coupons",
    label: "Coupons",
    icon: Ticket,
    permission: PERMISSIONS.COUPONS_MANAGE,
  },
  {
    to: "/admin/users",
    label: "Users",
    icon: Users,
    permission: PERMISSIONS.USERS_MANAGE,
  },
  { to: "/admin/permissions", label: "Permissions", icon: ShieldCheck },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const permissions = usePermissions();
  const { isAdminSidebarCollapsed, toggleAdminSidebar } = useUiStore();
  const navigate = useNavigate();
  const location = useLocation();
  // Mobile nav drawer state — the sidebar is off-canvas below md
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Close the drawer on route change via render-time state adjustment
  // (the documented alternative to setState-in-effect); covers link
  // clicks and browser back/forward alike
  const [prevPath, setPrevPath] = useState(location.pathname);
  if (prevPath !== location.pathname) {
    setPrevPath(location.pathname);
    setMobileNavOpen(false);
  }

  // Filter nav to only the sections this admin can access
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.permission || permissions.has(item.permission)
  );

  // Active item gets accent background; collapsed mode centers icons only
  const linkClass = ({ isActive }) =>
    cn(
      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      isActive
        ? "bg-accent text-accent-foreground"
        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
      // Collapsed styling applies at md+ only — the mobile drawer is always expanded
      isAdminSidebarCollapsed && "md:justify-center md:px-2"
    );

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 md:flex-row">
      {/* The entire admin area is private — keep it out of search indexes */}
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      {/* Mobile top bar: hamburger opens the off-canvas sidebar */}
      <div className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background px-4 md:hidden">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open admin menu"
        >
          <Menu className="size-5" />
        </Button>
        <span className="font-bold">Admin</span>
      </div>

      {/* Backdrop behind the mobile drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar: fixed off-canvas drawer below md, static rail at md+.
          w-64 on mobile; md:w-16/w-60 follows the persisted collapse pref. */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-background shadow-xl transition-transform duration-200 md:static md:z-auto md:shadow-none",
          isAdminSidebarCollapsed ? "md:w-16" : "md:w-60",
          mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b px-4">
          {/* Brand hides at md+ only when the rail is collapsed */}
          <Link
            to="/admin"
            className={cn("text-lg font-bold", isAdminSidebarCollapsed && "md:hidden")}
          >
            Admin
          </Link>
          {/* Collapse toggle is desktop-only; mobile uses the drawer */}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleAdminSidebar}
            aria-label={isAdminSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="max-md:hidden"
          >
            {isAdminSidebarCollapsed ? (
              <PanelLeftOpen className="size-5" />
            ) : (
              <PanelLeftClose className="size-5" />
            )}
          </Button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={linkClass}
              title={isAdminSidebarCollapsed ? item.label : undefined}
            >
              <item.icon className="size-5 shrink-0" />
              {/* Label hides at md+ only when the rail is collapsed */}
              <span className={cn(isAdminSidebarCollapsed && "md:hidden")}>
                {item.label}
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="border-t p-3">
          <div className={cn("flex items-center gap-2", isAdminSidebarCollapsed && "md:justify-center")}>
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">
              {(user?.name ?? user?.email ?? "A").slice(0, 1).toUpperCase()}
            </div>
            <div className={cn("min-w-0 flex-1", isAdminSidebarCollapsed && "md:hidden")}>
              <p className="truncate text-sm font-medium">{user?.name ?? "Admin"}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "mt-2 w-full",
              isAdminSidebarCollapsed && "md:justify-center md:px-2"
            )}
            onClick={() => {
              logout.mutate(undefined, { onSettled: () => navigate("/") });
            }}
          >
            <LogOut className="size-4" />
            <span className={cn(isAdminSidebarCollapsed && "md:hidden")}>Log out</span>
          </Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
        {permissions.isLoading ? (
          <PageLoader />
        ) : (
          // key on pathname replays the page-enter animation per navigation
          <div key={location.pathname} className="animate-page-enter">
            <Outlet />
          </div>
        )}
      </main>
    </div>
  );
}
