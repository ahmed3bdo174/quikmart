// Customer account page: profile edit, password change, and the saved-address
// book (add/edit/delete/set-default) used by checkout.
import { useState } from "react";
import Seo from "@/components/common/Seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/common/PasswordInput";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import { useAuth } from "@/features/auth/useAuth";
import {
  useAddresses,
  useCreateAddress,
  useUpdateAddress,
  useSetDefaultAddress,
  useDeleteAddress,
} from "@/features/account/useAccount";
import { getErrorMessage } from "@/api/client";
import { pickList } from "@/lib/utils";
import { toast } from "sonner";

// Blank address template; merged with `initial` for edit mode
const emptyAddress = {
  label: "",
  recipientName: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  governorate: "",
  postalCode: "",
};

// Reusable address form for both create and edit modes. Empty fields are
// stripped before submit so optional keys aren't sent as "".
function AddressForm({ initial, onSubmit, onCancel, isPending }) {
  const [form, setForm] = useState({ ...emptyAddress, ...initial });
  const update = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    // Drop blank fields — backend treats missing optional fields as unset
    onSubmit(Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== "")));
  };
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      {[
        ["label", "Label"],
        ["recipientName", "Recipient name *"],
        ["phone", "Phone *"],
        ["line1", "Address line 1 *"],
        ["line2", "Address line 2"],
        ["city", "City *"],
        ["governorate", "Governorate / State"],
        ["postalCode", "Postal code"],
      ].map(([field, placeholder]) => (
        <Input
          key={field}
          placeholder={placeholder}
          value={form[field] ?? ""}
          onChange={update(field)}
        />
      ))}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Saving…" : "Save address"}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

export default function AccountPage() {
  const { user, updateProfile, changePassword } = useAuth();
  const addresses = useAddresses();
  const createAddress = useCreateAddress();
  const updateAddress = useUpdateAddress();
  const setDefaultAddress = useSetDefaultAddress();
  const deleteAddress = useDeleteAddress();

  // profile=null means "not editing" — form falls back to the user object
  const [profile, setProfile] = useState(null);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  // editingAddress holds the id of the address being edited inline
  const [editingAddress, setEditingAddress] = useState(null);
  const [showNewAddress, setShowNewAddress] = useState(false);

  const addressList = pickList(addresses.data, "addresses", "items");
  // Editable copy seeded from the current user until first keystroke
  const profileData = profile ?? { name: user?.name ?? "", email: user?.email ?? "" };

  const saveProfile = (e) => {
    e.preventDefault();
    updateProfile.mutate(
      { name: profileData.name, email: profileData.email },
      {
        onSuccess: () => {
          setProfile(null);
          toast.success("Profile updated");
        },
      }
    );
  };

  // confirmPassword is client-only — only current/new go to the API
  const savePassword = (e) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("Passwords don't match");
      return;
    }
    changePassword.mutate(
      {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      },
      {
        onSuccess: () => {
          setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
          toast.success("Password changed");
        },
        onError: (error) => toast.error(getErrorMessage(error, "Couldn't change password")),
      }
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <Seo title="My account" noindex />
      <h1 className="text-2xl font-bold">My account</h1>

      {/* Section 1: profile name/email */}
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
            <Input
              placeholder="Name"
              value={profileData.name}
              onChange={(e) => setProfile({ ...profileData, name: e.target.value })}
            />
            <Input
              placeholder="Email"
              type="email"
              value={profileData.email}
              onChange={(e) => setProfile({ ...profileData, email: e.target.value })}
            />
            <Button type="submit" size="sm" className="sm:col-span-2 sm:w-fit" disabled={updateProfile.isPending}>
              {updateProfile.isPending ? "Saving…" : "Save profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Section 2: password change */}
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePassword} className="grid gap-3 sm:grid-cols-3">
            <PasswordInput
              placeholder="Current password"
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={(e) => setPasswordForm((f) => ({ ...f, currentPassword: e.target.value }))}
            />
            <PasswordInput
              placeholder="New password"
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm((f) => ({ ...f, newPassword: e.target.value }))}
            />
            <PasswordInput
              placeholder="Confirm new password"
              autoComplete="new-password"
              value={passwordForm.confirmPassword}
              onChange={(e) => setPasswordForm((f) => ({ ...f, confirmPassword: e.target.value }))}
            />
            <Button type="submit" size="sm" className="sm:col-span-3 sm:w-fit" disabled={changePassword.isPending}>
              {changePassword.isPending ? "Changing…" : "Change password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Section 3: saved addresses — list with inline edit form */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Addresses</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setShowNewAddress((v) => !v)}>
            {showNewAddress ? "Cancel" : "Add address"}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {showNewAddress && (
            <AddressForm
              onSubmit={(payload) =>
                createAddress.mutate(payload, {
                  onSuccess: () => setShowNewAddress(false),
                })
              }
              isPending={createAddress.isPending}
            />
          )}
          {addresses.isLoading ? (
            <PageLoader />
          ) : addressList.length === 0 && !showNewAddress ? (
            <p className="text-sm text-muted-foreground">No saved addresses.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {addressList.map((address) => (
                <li key={address.id} className="rounded-lg border p-4">
                  {editingAddress === address.id ? (
                    <AddressForm
                      initial={address}
                      isPending={updateAddress.isPending}
                      onCancel={() => setEditingAddress(null)}
                      onSubmit={(payload) =>
                        updateAddress.mutate(
                          { id: address.id, payload },
                          { onSuccess: () => setEditingAddress(null) }
                        )
                      }
                    />
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="text-sm">
                        <p className="font-medium">
                          {address.label && `${address.label} — `}
                          {address.recipientName}
                          {address.isDefault && (
                            <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">
                              Default
                            </span>
                          )}
                        </p>
                        <p className="text-muted-foreground">{address.phone}</p>
                        <p className="text-muted-foreground">
                          {[address.line1, address.line2, address.city, address.governorate]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {!address.isDefault && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDefaultAddress.mutate(address.id)}
                          >
                            Set default
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingAddress(address.id)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => deleteAddress.mutate(address.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
