// Admin dashboard: headline stat cards, revenue/order charts (lazy-loaded
// recharts chunk), and a grid of section cards linking to each admin area.
// Sections and stats are filtered by the admin's granted permissions.
import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  Package,
  FolderTree,
  ShoppingBag,
  Truck,
  Ticket,
  Users,
  ShieldCheck,
  Banknote,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import { usePermissions } from "@/features/auth/usePermissions";
import { useAdminStats } from "@/features/admin/useAdminStats";
import { PERMISSIONS } from "@/utils/constants";
import { formatPrice } from "@/utils/formatPrice";

// recharts is ~400KB — keep it out of the initial dashboard chunk and let
// the stat cards + section links paint while the chart chunk streams in
const DashboardCharts = lazy(() => import("./DashboardCharts"));

// Section definitions; `permission` hides the card when the admin lacks it
const SECTIONS = [
  { to: "/admin/products", label: "Products", icon: Package, permission: PERMISSIONS.PRODUCTS_MANAGE },
  { to: "/admin/categories", label: "Categories", icon: FolderTree, permission: PERMISSIONS.PRODUCTS_MANAGE },
  { to: "/admin/orders", label: "Orders", icon: ShoppingBag, permission: PERMISSIONS.ORDERS_MANAGE },
  { to: "/admin/shipments", label: "Shipments", icon: Truck, permission: PERMISSIONS.ORDERS_MANAGE },
  { to: "/admin/coupons", label: "Coupons", icon: Ticket, permission: PERMISSIONS.COUPONS_MANAGE },
  { to: "/admin/users", label: "Users", icon: Users, permission: PERMISSIONS.USERS_MANAGE },
  { to: "/admin/permissions", label: "Permissions", icon: ShieldCheck },
];

// Placeholder matching the charts grid so layout doesn't jump on load
const ChartsFallback = () => (
  <div className="grid gap-4 lg:grid-cols-3">
    <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-2" />
    <div className="h-64 animate-pulse rounded-xl bg-muted" />
    <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-3" />
  </div>
);

// Compact stat card: icon + label + formatted value
function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Icon className="size-5 text-muted-foreground" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold">{value}</p>
          {hint && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const permissions = usePermissions();
  const stats = useAdminStats();
  // Hide sections the admin can't access (mirrors sidebar filtering)
  const visible = SECTIONS.filter(
    (s) => !s.permission || permissions.has(s.permission)
  );

  const data = stats.data;
  const totals = data?.totals;

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Admin dashboard | QuikMart</title>
      </Helmet>
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Store overview and quick links.
        </p>
      </div>

      {/* Headline metrics — hidden entirely while loading so layout doesn't jump */}
      {stats.isLoading ? (
        <PageLoader />
      ) : stats.isError ? (
        <ErrorState
          description={stats.error?.message}
          onRetry={() => stats.refetch()}
        />
      ) : totals ? (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard
              icon={Banknote}
              label="Revenue (30d orders)"
              value={formatPrice(totals.revenue)}
            />
            <StatCard icon={ShoppingBag} label="Orders" value={totals.orders} />
            <StatCard
              icon={Clock}
              label="Pending orders"
              value={totals.pendingOrders}
            />
            <StatCard icon={Package} label="Products" value={totals.products} />
            <StatCard icon={Users} label="Customers" value={totals.users} />
            <StatCard
              icon={AlertTriangle}
              label="Low stock (≤5)"
              value={totals.lowStock}
            />
          </div>

          {/* Charts stream in after stats paint — recharts is a separate chunk */}
          <Suspense fallback={<ChartsFallback />}>
            <DashboardCharts data={data} />
          </Suspense>
        </>
      ) : null}

      {/* Quick-link section cards (permission-filtered) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((section) => (
          <Link key={section.to} to={section.to}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-6">
                <div className="flex size-11 items-center justify-center rounded-lg bg-muted">
                  <section.icon className="size-5" />
                </div>
                <span className="font-medium">{section.label}</span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
