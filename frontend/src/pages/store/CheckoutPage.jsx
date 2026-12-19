// Checkout page: pick saved/new shipping address, payment method, coupon,
// and order notes; submits an idempotent order creation then redirects to
// the new order's detail page.
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Seo from "@/components/common/Seo";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import EmptyState from "@/components/common/EmptyState";
import {
  useCart,
  useClearCart,
} from "@/features/cart/useCart";
import { useAddresses } from "@/features/account/useAccount";
import {
  useValidateCoupon,
  useCreateOrder,
  useInitiatePayment,
} from "@/features/checkout/useCheckout";
import { usePublicSettings } from "@/features/settings/useSettings";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS } from "@/utils/constants";

// Blank address template for the "new address" form mode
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

export default function CheckoutPage() {
  const navigate = useNavigate();
  const cart = useCart();
  const addresses = useAddresses();
  const clearCart = useClearCart();
  const validateCoupon = useValidateCoupon();
  const createOrder = useCreateOrder();
  const initiatePayment = useInitiatePayment();
  const settings = usePublicSettings();

  // "saved" picks an existing address; "new" collects one inline
  const [addressMode, setAddressMode] = useState("saved");
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [newAddress, setNewAddress] = useState(emptyAddress);
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [couponCode, setCouponCode] = useState("");
  // appliedCoupon holds the server-validated coupon to send with the order
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState({});

  const addressList = pickList(addresses.data, "addresses", "items");
  const cartItems = pickList(cart.data?.items ?? cart.data, "items", "lines");
  
  // Calculate shipping and COD fees based on settings
  const subtotal = cartItems.reduce((sum, item) => {
    const lineTotal = item.lineTotal ?? item.total ?? 0;
    return sum + Number(lineTotal);
  }, 0);
  
  const shippingFee = settings.data?.shippingFee ?? 50;
  const freeShippingThreshold = settings.data?.freeShippingThreshold ?? 500;
  const codFee = settings.data?.codFee ?? 0;
  
  // Coupon discount (if applied)
  const couponDiscount = appliedCoupon ? Number(appliedCoupon.discountAmount ?? appliedCoupon.discount ?? 0) : 0;
  const subtotalAfterDiscount = subtotal - couponDiscount;
  
  const appliedShippingFee = subtotalAfterDiscount >= freeShippingThreshold ? 0 : shippingFee;
  const appliedCodFee = paymentMethod === "cod" ? codFee : 0;
  const totalWithFees = subtotalAfterDiscount + appliedShippingFee + appliedCodFee;

  // Preferred address: explicit default > selected > first in list
  const defaultAddress = useMemo(
    () =>
      addressList.find((a) => a.isDefault) ??
      addressList.find((a) => String(a.id) === selectedAddressId) ??
      addressList[0],
    [addressList, selectedAddressId]
  );

  const updateAddress = (field) => (e) =>
    setNewAddress((a) => ({ ...a, [field]: e.target.value }));

  // Validates the coupon against the server (not just locally) before applying
  const applyCoupon = () => {
    const code = couponCode.trim();
    if (!code) return;
    validateCoupon.mutate(code, {
      onSuccess: (coupon) => {
        setAppliedCoupon(coupon ?? { code });
        toast.success("Coupon applied");
      },
    });
  };

  // Builds the order payload and submits. Uses either a saved address id or
  // an inline address object — never both.
  const placeOrder = () => {
    setErrors({});
    if (cartItems.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    let shippingAddressId;
    let shippingAddress;

    if (addressMode === "saved") {
      // Resolve the chosen (or default) saved address
      const address =
        addressList.find((a) => String(a.id) === selectedAddressId) ?? defaultAddress;
      if (!address) {
        setErrors({ address: "Please add a shipping address first" });
        return;
      }
      shippingAddressId = address.id;
    } else {
      // New-address mode: required fields checked client-side first
      const required = ["recipientName", "phone", "line1", "city"];
      const missing = required.filter((f) => !newAddress[f]?.trim());
      if (missing.length) {
        setErrors({ address: "Please fill in all required address fields" });
        return;
      }
      shippingAddress = Object.fromEntries(
        Object.entries(newAddress).filter(([, v]) => v.trim() !== "")
      );
    }

    createOrder.mutate(
      {
        // Map cart lines to the order item shape the API expects
        items: cartItems.map((item) => ({
          productId: item.productId ?? item.product?.id ?? item.product_id,
          variantId: item.variantId ?? item.variant?.id ?? item.variant_id ?? undefined,
          quantity: item.quantity,
        })),
        // Backend expects addressId (not shippingAddressId) or shippingAddress object
        addressId: addressMode === "saved" ? shippingAddressId : undefined,
        shippingAddress: addressMode === "new" ? shippingAddress : undefined,
        paymentMethod,
        couponCode: appliedCoupon?.code ?? appliedCoupon?.coupon?.code ?? undefined,
        // Backend expects notes (not customerNotes)
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: (order) => {
          // Cart is emptied server-side by order creation; clear locally too
          clearCart.mutate();
          
          // For online payments, redirect to payment gateway
          if (paymentMethod === "online") {
            initiatePayment.mutate(order.id, {
              onSuccess: (payment) => {
                if (payment.checkoutUrl) {
                  // Redirect to Stripe checkout
                  window.location.href = payment.checkoutUrl;
                } else {
                  // Fallback to order page if no checkout URL
                  navigate(`/orders/${order.id}`, { replace: true });
                }
              },
              onError: (error) => {
                // If payment initiation fails, still go to order page
                console.error("Payment initiation failed:", error);
                navigate(`/orders/${order.id}`, { replace: true });
              },
            });
          } else {
            // For COD, go directly to order confirmation
            navigate(`/orders/${order.id}`, { replace: true });
          }
        },
      }
    );
  };

  // Guard states: can't check out with an empty/unloadable cart
  if (cart.isLoading) return <PageLoader />;
  if (cart.isError)
    return (
      <EmptyState
        title="Couldn't load your cart"
        description={cart.error?.message}
      />
    );
  if (cartItems.length === 0)
    return (
      <EmptyState
        title="Your cart is empty"
        description="Add some products before checking out."
        actionLabel="Shop products"
        actionTo="/products"
      />
    );

  return (
    <div className="flex flex-col gap-6">
      <Seo title="Checkout" noindex />
      <h1 className="text-2xl font-bold">Checkout</h1>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Left column: address, payment method, notes */}
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Shipping address</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {errors.address && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {errors.address}
                </p>
              )}
              {/* Saved vs new address toggle — only shown when the user has
                  saved addresses */}
              {addressList.length > 0 && (
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="addressMode"
                      checked={addressMode === "saved"}
                      onChange={() => setAddressMode("saved")}
                    />
                    Saved address
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="addressMode"
                      checked={addressMode === "new"}
                      onChange={() => setAddressMode("new")}
                    />
                    New address
                  </label>
                </div>
              )}

              {addressMode === "saved" ? (
                addressList.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No saved addresses.{" "}
                    <button
                      type="button"
                      className="text-primary underline"
                      onClick={() => setAddressMode("new")}
                    >
                      Enter a new address
                    </button>
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Select
                      value={selectedAddressId || String(defaultAddress?.id ?? "")}
                      onChange={(e) => setSelectedAddressId(e.target.value)}
                      aria-label="Shipping address"
                    >
                      {addressList.map((address) => (
                        <option key={address.id} value={address.id}>
                          {address.label
                            ? `${address.label} — `
                            : ""}
                          {address.recipientName ?? address.fullName ?? ""},{" "}
                          {address.city ?? ""}
                        </option>
                      ))}
                    </Select>
                    {defaultAddress && (
                      <p className="text-sm text-muted-foreground">
                        {[defaultAddress.line1, defaultAddress.city, defaultAddress.governorate]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    )}
                  </div>
                )
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["label", "Label (e.g. Home)"],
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
                      value={newAddress[field]}
                      onChange={updateAddress(field)}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment method selector */}
          <Card>
            <CardHeader>
              <CardTitle>Payment method</CardTitle>
            </CardHeader>
            <CardContent>
              <Select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                aria-label="Payment method"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </CardContent>
          </Card>

          {/* Optional customer notes passed to the order */}
          <Card>
            <CardHeader>
              <CardTitle>Order notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder="Any special instructions…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right column: itemized summary, coupon, place-order CTA */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order summary</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ul className="flex flex-col gap-2 text-sm">
              {cartItems.map((item) => (
                <li key={item.id ?? item.itemId} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {item.title ?? item.product?.name ?? item.name} × {item.quantity}
                  </span>
                  <span className="shrink-0">
                    {formatPrice(item.lineTotal ?? item.total ?? "")}
                  </span>
                </li>
              ))}
            </ul>

            {/* Coupon validate-then-apply flow */}
            <div className="flex gap-2">
              <Input
                placeholder="Coupon code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={applyCoupon}
                disabled={validateCoupon.isPending || !couponCode.trim()}
              >
                Apply
              </Button>
            </div>
            {appliedCoupon && (
              <p className="text-sm text-green-600">
                Coupon{" "}
                {appliedCoupon.code ?? appliedCoupon.coupon?.code ?? couponCode}{" "}
                applied
              </p>
            )}

            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            {appliedShippingFee > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Shipping</span>
                <span>{formatPrice(appliedShippingFee)}</span>
              </div>
            )}
            {appliedShippingFee === 0 && subtotal >= freeShippingThreshold && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Shipping</span>
                <span className="text-green-600">Free</span>
              </div>
            )}
            {appliedCodFee > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cash on delivery fee</span>
                <span>{formatPrice(appliedCodFee)}</span>
              </div>
            )}

            <div className="flex justify-between border-t pt-3 font-semibold">
              <span>Total</span>
              <span>{formatPrice(totalWithFees)}</span>
            </div>

            <Button
              className="w-full"
              size="lg"
              onClick={placeOrder}
              disabled={createOrder.isPending}
            >
              {createOrder.isPending ? "Placing order…" : "Place order"}
            </Button>
            <Button variant="ghost" className="w-full" asChild>
              <Link to="/cart">Back to cart</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
