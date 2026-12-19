// Admin settings page: configure shipping fees, COD fees, and other store settings
import { useState } from "react";
import Seo from "@/components/common/Seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import { useAdminSettings, useUpdateSettings } from "@/features/settings/useSettings";
import { formatPrice } from "@/utils/formatPrice";

export default function SettingsPage() {
  const settings = useAdminSettings();
  const updateSettings = useUpdateSettings();
  const [formData, setFormData] = useState({
    shipping_fee: "50",
    free_shipping_threshold: "500",
    cod_fee: "0",
  });
  const [errors, setErrors] = useState({});
  const [initialized, setInitialized] = useState(false);

  // Populate form when settings load (only once)
  if (settings.data && !initialized) {
    setFormData({
      shipping_fee: settings.data.shipping_fee?.value ?? "50",
      free_shipping_threshold: settings.data.free_shipping_threshold?.value ?? "500",
      cod_fee: settings.data.cod_fee?.value ?? "0",
    });
    setInitialized(true);
  }

  const handleChange = (field) => (e) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    // Clear error when user types
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const validate = () => {
    const newErrors = {};
    const fields = ["shipping_fee", "free_shipping_threshold", "cod_fee"];
    
    for (const field of fields) {
      const value = Number(formData[field]);
      if (isNaN(value) || value < 0) {
        newErrors[field] = "Must be a non-negative number";
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    
    updateSettings.mutate({
      shipping_fee: formData.shipping_fee,
      free_shipping_threshold: formData.free_shipping_threshold,
      cod_fee: formData.cod_fee,
    });
  };

  if (settings.isLoading) return <PageLoader />;
  if (settings.isError)
    return <ErrorState description={settings.error?.message} onRetry={() => settings.refetch()} />;

  return (
    <div className="flex flex-col gap-6">
      <Seo title="Settings" noindex />
      <h1 className="text-2xl font-bold">Store Settings</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {/* Shipping Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Shipping</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">
                Shipping Fee ({formatPrice(Number(formData.shipping_fee) || 0)})
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.shipping_fee}
                onChange={handleChange("shipping_fee")}
                placeholder="50"
              />
              {errors.shipping_fee && (
                <p className="text-sm text-destructive">{errors.shipping_fee}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Flat shipping fee charged when order subtotal is below the free shipping threshold.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">
                Free Shipping Threshold ({formatPrice(Number(formData.free_shipping_threshold) || 0)})
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.free_shipping_threshold}
                onChange={handleChange("free_shipping_threshold")}
                placeholder="500"
              />
              {errors.free_shipping_threshold && (
                <p className="text-sm text-destructive">{errors.free_shipping_threshold}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Orders with subtotal equal to or above this amount get free shipping.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Payment Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Payment</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">
                Cash on Delivery Fee ({formatPrice(Number(formData.cod_fee) || 0)})
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={formData.cod_fee}
                onChange={handleChange("cod_fee")}
                placeholder="0"
              />
              {errors.cod_fee && (
                <p className="text-sm text-destructive">{errors.cod_fee}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Additional fee charged when customer selects cash on delivery payment method.
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-4">
          <Button type="submit" disabled={updateSettings.isPending}>
            {updateSettings.isPending ? "Saving..." : "Save Settings"}
          </Button>
          <Button type="button" variant="outline" onClick={() => settings.refetch()}>
            Reset
          </Button>
        </div>
      </form>
    </div>
  );
}
