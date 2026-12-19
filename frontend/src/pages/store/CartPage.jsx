// Shopping cart page: line items with quantity editing and removal, plus an
// order-summary sidebar with subtotal and checkout CTA.
import { Link } from "react-router-dom";
import Seo from "@/components/common/Seo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import VariantSelector from "@/components/common/VariantSelector";
import {
  useCart,
  useUpdateCartItem,
  useRemoveCartItem,
  useClearCart,
  useAddToCart,
} from "@/features/cart/useCart";
import { useCurrentUser } from "@/features/auth/useAuth";
import { useUiStore } from "@/stores/ui.store";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";
import { LIMITS } from "@/utils/constants";

// Stable React key for a cart line (id preferred over itemId)
const itemKey = (item) => item.id ?? item.itemId;

export default function CartPage() {
  const { user } = useCurrentUser();
  const { openAuthModal } = useUiStore();
  // Cart API requires auth — guests get a login prompt, not a 401 error
  const cart = useCart({ enabled: Boolean(user) });
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();
  const clearCart = useClearCart();
  const addToCart = useAddToCart();

  const data = cart.data;
  // Normalize response shape: { items } or { lines }; totals may be named
  // subtotal or total depending on endpoint version
  const items = pickList(data?.items ?? data, "items", "lines");
  const subtotal = data?.subtotal ?? data?.total ?? null;

  // Full-page loading/error states replace the whole layout
  if (cart.isLoading) return <PageLoader />;
  if (cart.isError)
    return <ErrorState description={cart.error?.message} onRetry={() => cart.refetch()} />;

  const handleAddVariant = (productId, variantId) => {
    addToCart.mutate({ productId, variantId, quantity: 1 });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Cart is private/thin content — keep it out of search results */}
      <Seo title="Your cart" noindex />
      <h1 className="text-2xl font-bold">Your cart</h1>

      {!user ? (
        <EmptyState
          title="Log in to view your cart"
          description="Your cart is tied to your account so it follows you across devices."
          actionLabel="Log in"
          onAction={() => openAuthModal()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Browse our products and add something you like."
          actionLabel="Shop products"
          actionTo="/products"
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <ul className="flex flex-col gap-4">
            {items.map((item) => {
              const key = itemKey(item);
              // API returns flat fields: title, imageUrl, variantName, unitPrice, lineTotal
              const name = item.title ?? item.name ?? "Item";
              const image = item.imageUrl ?? item.image ?? item.product?.images?.[0];
              const price = item.unitPrice ?? item.price ?? item.product?.price;
              const lineTotal = item.lineTotal ?? item.total;
              const variantName = item.variantName ?? item.variant?.name;
              const stock = item.stock ?? item.product?.stock;
              const available = item.available ?? true;
              const hasVariants = item.variantId !== null && item.variantId !== undefined;
              
              return (
                <li key={key}>
                  <Card className={!available ? "opacity-60" : ""}>
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                      <Link
                        to={`/products/${item.slug ?? item.product?.slug ?? item.productId ?? ""}`}
                        className="size-20 shrink-0 overflow-hidden rounded-lg bg-muted"
                      >
                        {typeof image === "string" ? (
                          <img src={image} alt={name} className="size-full object-cover" />
                        ) : image?.url ? (
                          <img src={image.url} alt={name} className="size-full object-cover" />
                        ) : (
                          <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                            No image
                          </div>
                        )}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/products/${item.slug ?? item.product?.slug ?? item.productId ?? ""}`}
                          className="font-medium hover:underline"
                        >
                          {name}
                        </Link>
                        {variantName && (
                          <p className="text-sm text-muted-foreground">Variant: {variantName}</p>
                        )}
                        {stock != null && (
                          <p className="text-xs text-muted-foreground">
                            {stock} in stock
                          </p>
                        )}
                        {!available && (
                          <p className="text-xs text-destructive font-medium">
                            Unavailable - remove to continue
                          </p>
                        )}
                        <p className="mt-1 text-sm text-muted-foreground">
                          {price != null && `${formatPrice(price)} each`}
                        </p>
                        {/* Variant selector for products with variants */}
                        {hasVariants && item.slug && (
                          <VariantSelector
                            productId={item.productId}
                            productSlug={item.slug}
                            currentVariantId={item.variantId}
                            onAddVariant={handleAddVariant}
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {/* Quantity controls with +/- buttons */}
                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => {
                              const newQty = Math.max(1, item.quantity - 1);
                              if (newQty !== item.quantity) {
                                updateItem.mutate({ itemId: key, quantity: newQty });
                              }
                            }}
                            disabled={updateItem.isPending || item.quantity <= 1}
                          >
                            −
                          </Button>
                          <span className="w-8 text-center text-sm font-medium">
                            {item.quantity}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => {
                              const newQty = Math.min(LIMITS.MAX_QUANTITY_PER_ITEM, item.quantity + 1);
                              if (newQty !== item.quantity) {
                                updateItem.mutate({ itemId: key, quantity: newQty });
                              }
                            }}
                            disabled={updateItem.isPending || item.quantity >= LIMITS.MAX_QUANTITY_PER_ITEM}
                          >
                            +
                          </Button>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeItem.mutate(key)}
                          disabled={removeItem.isPending}
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="w-24 text-right font-semibold">
                        {lineTotal != null ? formatPrice(lineTotal) : ""}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>

          {/* Order summary sidebar */}
          <Card className="h-fit">
            <CardContent className="flex flex-col gap-4 p-5">
              <h2 className="text-lg font-semibold">Summary</h2>
              {subtotal != null && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatPrice(subtotal)}</span>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Shipping and taxes calculated at checkout.
              </p>
              <Button asChild className="w-full">
                <Link to="/checkout">Proceed to checkout</Link>
              </Button>
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => clearCart.mutate()}
                disabled={clearCart.isPending}
              >
                Clear cart
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
