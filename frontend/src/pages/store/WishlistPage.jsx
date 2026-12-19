// Customer wishlist page: grid of saved items with remove (heart) and
// quick "add to cart" actions per item.
import Seo from "@/components/common/Seo";
import { Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import {
  useWishlist,
  useRemoveFromWishlist,
} from "@/features/wishlist/useWishlist";
import { useAddToCart } from "@/features/cart/useCart";
import { formatPrice } from "@/utils/formatPrice";
import { pickList } from "@/lib/utils";

export default function WishlistPage() {
  const wishlist = useWishlist();
  const removeFromWishlist = useRemoveFromWishlist();
  const addToCart = useAddToCart();

  const items = pickList(wishlist.data, "items", "wishlist");

  // Wishlist items may nest the product or carry product fields directly
  const productOf = (item) => item.product ?? item;

  return (
    <div className="flex flex-col gap-6">
      <Seo title="Wishlist" noindex />
      <h1 className="text-2xl font-bold">Wishlist</h1>

      {wishlist.isLoading ? (
        <PageLoader />
      ) : wishlist.isError ? (
        <ErrorState onRetry={() => wishlist.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any product to save it here."
          actionLabel="Browse products"
          actionTo="/products"
        />
      ) : (
        <ul className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const product = productOf(item);
            const key = item.id ?? item.itemId ?? product.id;
            return (
              <li key={key}>
                <Card className="h-full">
                  <CardContent className="flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      {/* Product name links to its detail page */}
                      <div className="min-w-0">
                        <a
                          href={`/products/${product.slug ?? product.id}`}
                          className="font-medium hover:underline"
                        >
                          {product.name}
                        </a>
                        <p className="text-sm font-semibold">
                          {formatPrice(product.price)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Remove from wishlist"
                        onClick={() => removeFromWishlist.mutate(key)}
                        disabled={removeFromWishlist.isPending}
                      >
                        <Heart className="size-5 fill-current text-destructive" />
                      </Button>
                    </div>
                    {/* Quick-add uses the item's variant, else the product's
                        first variant */}
                    <Button
                      variant="outline"
                      size="sm"
                      className="self-start"
                      onClick={() =>
                        addToCart.mutate({
                          productId: product.id,
                          variantId: item.variantId ?? product.variants?.[0]?.id,
                          quantity: 1,
                        })
                      }
                      disabled={addToCart.isPending}
                    >
                      <ShoppingCart className="size-4" />
                      Add to cart
                    </Button>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
