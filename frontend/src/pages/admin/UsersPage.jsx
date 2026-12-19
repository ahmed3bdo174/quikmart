// Admin users list: searchable, paginated table of all customers/admins.
// Rows link to the user detail page for role/status/permission management.
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import { useAdminUsers } from "@/features/admin/users/useAdminUsers";
import { pickList, pickTotal } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { PAGE_SIZES, ROLES } from "@/utils/constants";

export default function UsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Debounced search input; page number stays in the URL
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const debouncedSearch = useDebounce(search, 400);
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const users = useAdminUsers({
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    page,
  });
  const userList = pickList(users.data, "users", "items");
  const total = pickTotal(users.data);
  const totalPages = total != null ? Math.ceil(total / PAGE_SIZES.ADMIN_TABLE) : null;

  // Pagination writes only the page param, preserving search etc.
  const setPage = (next) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", String(next));
    setSearchParams(params);
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Users | Admin</title>
      </Helmet>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Users</h1>
          {total != null && (
            <p className="text-sm text-muted-foreground">{total} users</p>
          )}
        </div>
        {/* Search box — debounced before it reaches the query */}
        <Input
          placeholder="Search users…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-56"
        />
      </div>

      {users.isLoading ? (
        <PageLoader />
      ) : users.isError ? (
        <ErrorState onRetry={() => users.refetch()} />
      ) : userList.length === 0 ? (
        <EmptyState title="No users found" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {userList.map((user) => (
                  <tr key={user.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/users/${user.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {user.name ?? "—"}
                      </Link>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={user.role === ROLES.ADMIN ? "default" : "secondary"}>
                        {user.role ?? "customer"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={user.isActive === false ? "destructive" : "outline"}>
                        {user.isActive === false ? "Disabled" : "Active"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages != null && totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
