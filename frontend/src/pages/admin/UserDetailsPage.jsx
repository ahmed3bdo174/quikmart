// Admin user detail page: edit role/status, view order stats, and (for admin
// users only, behind PermissionGate) grant/revoke permissions.
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import PermissionGate from "@/routes/PermissionGate";
import { useAdminUser, useUpdateUser } from "@/features/admin/users/useAdminUsers";
import {
  useAdminPermissions,
  useAllPermissions,
  useGrantPermission,
  useRevokePermission,
} from "@/features/admin/permissions/useAdminPermissions";
import { pickList } from "@/lib/utils";
import { PERMISSIONS, ROLES } from "@/utils/constants";

export default function UserDetailsPage() {
  const { id } = useParams();
  const user = useAdminUser(id);
  const updateUser = useUpdateUser();
  const permissions = useAdminPermissions(id);
  const allPermissions = useAllPermissions();
  const grant = useGrantPermission();
  const revoke = useRevokePermission();

  // Grant-permission form state
  const [grantForm, setGrantForm] = useState({ permissionCode: "", canGrant: false });

  const data = user.data;
  const userPermissions = pickList(permissions.data, "permissions", "items");
  const permissionCatalog = pickList(allPermissions.data, "permissions", "items");

  if (user.isLoading) return <PageLoader />;
  if (user.isError)
    return <ErrorState onRetry={() => user.refetch()} />;
  if (!data) return <EmptyState title="User not found" />;

  // Permissions already granted — excluded from the grant dropdown
  const grantedCodes = new Set(userPermissions.map((p) => p.code ?? p.permissionCode));
  const grantable = permissionCatalog.filter((p) => !grantedCodes.has(p.code));

  const submitGrant = (e) => {
    e.preventDefault();
    if (!grantForm.permissionCode) return;
    grant.mutate(
      { userId: data.id, ...grantForm },
      { onSuccess: () => setGrantForm({ permissionCode: "", canGrant: false }) }
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>{data.name ?? "User"} | Admin</title>
      </Helmet>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{data.name ?? "User"}</h1>
          <p className="text-sm text-muted-foreground">{data.email}</p>
        </div>
        <div className="flex gap-2">
          <Badge variant={data.role === ROLES.ADMIN ? "default" : "secondary"}>
            {data.role ?? "customer"}
          </Badge>
          <Badge variant={data.isActive === false ? "destructive" : "outline"}>
            {data.isActive === false ? "Disabled" : "Active"}
          </Badge>
        </div>
      </div>

      {/* Role/status edit form */}
      <Card>
        <CardHeader>
          <CardTitle>Edit user</CardTitle>
        </CardHeader>
        <CardContent>
          <UserEditForm user={data} mutation={updateUser} />
        </CardContent>
      </Card>

      {/* Permission management — only for admin-role users, and the whole
          card is hidden without users.manage permission */}
      {data.role === ROLES.ADMIN && (
        <PermissionGate permission={PERMISSIONS.USERS_MANAGE}>
          <Card>
            <CardHeader>
              <CardTitle>Permissions</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {permissions.isLoading ? (
                <PageLoader />
              ) : userPermissions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No explicit permissions granted.
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {userPermissions.map((p) => {
                    const code = p.code ?? p.permissionCode;
                    return (
                      <li key={code} className="flex items-center gap-2">
                        <Badge variant="secondary">{code}</Badge>
                        {p.canGrant && <Badge variant="outline">can grant</Badge>}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() => revoke.mutate({ userId: data.id, code })}
                        >
                          Revoke
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <form onSubmit={submitGrant} className="flex flex-wrap items-end gap-3 border-t pt-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium" htmlFor="perm-code">
                    Permission
                  </label>
                  <Select
                    id="perm-code"
                    value={grantForm.permissionCode}
                    onChange={(e) =>
                      setGrantForm((f) => ({ ...f, permissionCode: e.target.value }))
                    }
                    className="w-56"
                  >
                    <option value="">Select…</option>
                    {grantable.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code}
                        {p.description ? ` — ${p.description}` : ""}
                      </option>
                    ))}
                  </Select>
                </div>
                <label className="flex items-center gap-2 pb-2 text-sm">
                  <input
                    type="checkbox"
                    checked={grantForm.canGrant}
                    onChange={(e) =>
                      setGrantForm((f) => ({ ...f, canGrant: e.target.checked }))
                    }
                  />
                  Can grant
                </label>
                <Button type="submit" size="sm" disabled={!grantForm.permissionCode || grant.isPending}>
                  Grant
                </Button>
              </form>
            </CardContent>
          </Card>
        </PermissionGate>
      )}

      <p className="text-sm">
        <Link to="/admin/users" className="text-primary underline">
          ← Back to users
        </Link>
      </p>
    </div>
  );
}

// Inline edit form for name/email/role/isActive. Local state seeds from the
// loaded user; submit sends the whole form as the update payload.
function UserEditForm({ user, mutation }) {
  const [form, setForm] = useState({
    name: user.name ?? "",
    email: user.email ?? "",
    role: user.role ?? ROLES.CUSTOMER,
    isActive: user.isActive !== false,
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate({ id: user.id, payload: form });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <Input
        placeholder="Name"
        value={form.name}
        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
      />
      <Input
        placeholder="Email"
        type="email"
        value={form.email}
        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
      />
      <Select
        value={form.role}
        onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
        aria-label="Role"
      >
        <option value={ROLES.CUSTOMER}>Customer</option>
        <option value={ROLES.ADMIN}>Admin</option>
      </Select>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
        />
        Active
      </label>
      <Button type="submit" size="sm" className="sm:col-span-2 sm:w-fit" disabled={mutation.isPending}>
        {mutation.isPending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}
