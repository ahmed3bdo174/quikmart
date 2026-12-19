// Admin permissions reference page: read-only table of every permission
// code in the system (granting happens on the user detail page).
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import { useAllPermissions } from "@/features/admin/permissions/useAdminPermissions";
import { pickList } from "@/lib/utils";

export default function PermissionsPage() {
  const permissions = useAllPermissions();
  const list = pickList(permissions.data, "permissions", "items");

  // Field fallbacks tolerate permission.code vs permission.permissionCode

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Permissions | Admin</title>
      </Helmet>
      <div>
        <h1 className="text-2xl font-bold">Permissions</h1>
        <p className="text-sm text-muted-foreground">
          All permission codes in the system.
        </p>
      </div>

      {permissions.isLoading ? (
        <PageLoader />
      ) : permissions.isError ? (
        <ErrorState onRetry={() => permissions.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title="No permissions defined" />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium">Grantable</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((permission) => {
                const code = permission.code ?? permission.permissionCode;
                return (
                  <tr key={code} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono font-medium">{code}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {permission.description ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {permission.canGrant ? (
                        <Badge variant="outline">Yes</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
