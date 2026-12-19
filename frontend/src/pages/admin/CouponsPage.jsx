// Admin coupons page: create/edit, activate/deactivate, and delete offer codes.
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import {
  useAdminCoupons,
  useCreateCoupon,
  useUpdateCoupon,
  useDeleteCoupon,
} from "@/features/admin/coupons/useAdminCoupons";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";

// Blank coupon form; editingId switches the form to update mode
const emptyForm = {
  code: "",
  discountType: "percentage",
  discountValue: "",
  minOrderAmount: "",
  maxDiscount: "",
  usageLimit: "",
  perUserLimit: "",
  startsAt: "",
  expiresAt: "",
  isActive: true,
};

const toDateTimeInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

export default function CouponsPage() {
  const coupons = useAdminCoupons();
  const createCoupon = useCreateCoupon();
  const updateCoupon = useUpdateCoupon();
  const deleteCoupon = useDeleteCoupon();

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const couponList = pickList(coupons.data, "coupons", "items");

  const update = (field) => (e) =>
    // isActive is a checkbox (checked), everything else a text input (value)
    setForm((f) => ({
      ...f,
      [field]: field === "isActive" ? e.target.checked : e.target.value,
    }));

  const toPayload = () => ({
    code: form.code,
    discountType: form.discountType,
    discountValue: Number(form.discountValue),
    minOrderAmount: form.minOrderAmount === "" ? 0 : Number(form.minOrderAmount),
    maxDiscount: form.maxDiscount === "" ? null : Number(form.maxDiscount),
    usageLimit: form.usageLimit === "" ? null : Number(form.usageLimit),
    perUserLimit: form.perUserLimit === "" ? null : Number(form.perUserLimit),
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
    expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
    isActive: form.isActive,
  });

  const submit = (e) => {
    e.preventDefault();
    const payload = toPayload();
    if (editingId) {
      updateCoupon.mutate({ id: editingId, payload }, { onSuccess: reset });
    } else {
      createCoupon.mutate(payload, { onSuccess: reset });
    }
  };

  const reset = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const startEdit = (coupon) => {
    setEditingId(coupon.id);
    setForm({
      code: coupon.code ?? "",
      discountType: coupon.discountType ?? "percentage",
      discountValue: coupon.discountValue ?? "",
      minOrderAmount: coupon.minOrderAmount ?? "",
      maxDiscount: coupon.maxDiscount ?? "",
      usageLimit: coupon.usageLimit ?? "",
      perUserLimit: coupon.perUserLimit ?? "",
      startsAt: toDateTimeInput(coupon.startsAt),
      expiresAt: toDateTimeInput(coupon.expiresAt),
      isActive: coupon.isActive !== false,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Coupons | Admin</title>
      </Helmet>
      <h1 className="text-2xl font-bold">Coupons</h1>

      {/* Active coupon codes are displayed in the storefront offer ribbon. */}
      <Card>
        <CardHeader>
          <CardTitle>{editingId ? "Edit coupon" : "New coupon"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
            <Input placeholder="Code *" value={form.code} onChange={update("code")} required />
            <Select
              value={form.discountType}
              onChange={update("discountType")}
              aria-label="Discount type"
            >
              <option value="percentage">Percentage</option>
              <option value="fixed">Fixed amount</option>
            </Select>
            <Input
              placeholder="Discount value *"
              type="number"
              step="0.01"
              min="0.01"
              value={form.discountValue}
              onChange={update("discountValue")}
              required
            />
            <Input
              placeholder="Minimum order amount"
              type="number"
              step="0.01"
              min="0"
              value={form.minOrderAmount}
              onChange={update("minOrderAmount")}
            />
            <Input
              placeholder="Maximum discount"
              type="number"
              step="0.01"
              min="0.01"
              value={form.maxDiscount}
              onChange={update("maxDiscount")}
            />
            <Input
              placeholder="Usage limit"
              type="number"
              min="1"
              step="1"
              value={form.usageLimit}
              onChange={update("usageLimit")}
            />
            <Input
              placeholder="Uses per customer"
              type="number"
              min="1"
              step="1"
              value={form.perUserLimit}
              onChange={update("perUserLimit")}
            />
            <Input
              aria-label="Offer starts at"
              type="datetime-local"
              value={form.startsAt}
              onChange={update("startsAt")}
            />
            <Input
              aria-label="Offer expires at"
              type="datetime-local"
              value={form.expiresAt}
              onChange={update("expiresAt")}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={update("isActive")}
              />
              Active
            </label>
            <div className="flex gap-2 sm:col-span-3">
              <Button type="submit" size="sm" disabled={createCoupon.isPending || updateCoupon.isPending}>
                {editingId ? "Save changes" : "Create coupon"}
              </Button>
              {editingId && (
                <Button type="button" size="sm" variant="ghost" onClick={reset}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
          <p className="mt-3 text-sm text-muted-foreground">
            Active offers appear in the storefront&apos;s moving red ribbon.
          </p>
        </CardContent>
      </Card>

      {coupons.isLoading ? (
        <PageLoader />
      ) : coupons.isError ? (
        <ErrorState onRetry={() => coupons.refetch()} />
      ) : couponList.length === 0 ? (
        <EmptyState title="No coupons" />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Discount</th>
                <th className="px-4 py-3 font-medium">Usage</th>
                <th className="px-4 py-3 font-medium">Expires</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {couponList.map((coupon) => (
                <tr key={coupon.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono font-medium">{coupon.code}</td>
                  <td className="px-4 py-3">
                    {coupon.discountType === "percentage"
                      ? `${coupon.discountValue}%`
                      : formatPrice(coupon.discountValue)}
                  </td>
                  <td className="px-4 py-3">
                    {coupon.usedCount ?? 0}
                    {coupon.usageLimit != null && ` / ${coupon.usageLimit}`}
                  </td>
                  <td className="px-4 py-3">
                    {coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={coupon.isActive === false ? "secondary" : "default"}>
                      {coupon.isActive === false ? "Inactive" : "Active"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={updateCoupon.isPending}
                        onClick={() =>
                          updateCoupon.mutate({
                            id: coupon.id,
                            payload: { isActive: coupon.isActive === false },
                          })
                        }
                      >
                        {coupon.isActive === false ? "Activate" : "Deactivate"}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => startEdit(coupon)}>
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive"
                        onClick={() => {
                          if (window.confirm(`Delete coupon "${coupon.code}"?`)) {
                            deleteCoupon.mutate(coupon.id);
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
