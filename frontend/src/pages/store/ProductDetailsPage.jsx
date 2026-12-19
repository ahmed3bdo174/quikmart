// Product detail page: image gallery with thumbnails, variant/quantity
// selection, add-to-cart and wishlist actions, and the reviews section
// (list + submit form for logged-in users).
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Seo from "@/components/common/Seo";
import { SITE_NAME, absoluteUrl } from "@/utils/seo";
import { Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import { useProduct } from "@/features/catalog/useCatalog";
import { useAddToCart } from "@/features/cart/useCart";
import {
  useProductReviews,
  useCreateReview,
} from "@/features/reviews/useReviews";
import {
  useWishlist,
  useAddToWishlist,
  useRemoveFromWishlist,
} from "@/features/wishlist/useWishlist";
import { useCurrentUser } from "@/features/auth/useAuth";
import { formatPrice } from "@/utils/formatPrice";
import { assetUrl } from "@/api/client";
import { pickList } from "@/lib/utils";
import { useUiStore } from "@/stores/ui.store";
import { LIMITS, CURRENCY } from "@/utils/constants";

// Normalizes an image entry (string URL or {url|path} object) to an absolute URL
const imageUrl = (image) =>
  assetUrl(typeof image === "string" ? image : image?.url ?? image?.path);

export default function ProductDetailsPage() {
  const { slug } = useParams();
  const product = useProduct(slug);
  const { openAuthModal } = useUiStore();
  const { user } = useCurrentUser();
  const addToCart = useAddToCart();
  // Wishlist only fetches for logged-in users
  const wishlist = useWishlist({ enabled: Boolean(user) });
  const addToWishlist = useAddToWishlist();
  const removeFromWishlist = useRemoveFromWishlist();

  const data = product.data;
  const variants = pickList(data?.variants, "variants");
  const images = pickList(data?.images, "images");
  // Gallery/selection state: which image is shown, which variant, quantity
  const [selectedImage, setSelectedImage] = useState(0);
  const [variantId, setVariantId] = useState("");
  const [quantity, setQuantity] = useState(1);

  // Reviews load once the product id is known
  const reviews = useProductReviews(data?.id, {});
  const reviewList = pickList(reviews.data, "reviews", "items");
  const createReview = useCreateReview(data?.id);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: "", comment: "" });

  // Finds this product in the user's wishlist to toggle the heart state
  const wishlistItem = useMemo(
    () =>
      pickList(wishlist.data, "items").find(
        (item) => item.productId === data?.id || item.product?.id === data?.id
      ),
    [wishlist.data, data?.id]
  );

  if (product.isLoading) return <PageLoader />;
  if (product.isError)
    return <ErrorState description={product.error?.message} onRetry={() => product.refetch()} />;
  if (!data) return <EmptyState title="Product not found" />;

  // Selected variant drives price/stock display; falls back to first variant
  const activeVariant = variants.find((v) => String(v.id) === variantId) ?? variants[0];
  const price = activeVariant?.price ?? data.price;
  const stock = activeVariant?.stock ?? data.stock;
  const outOfStock = stock != null && stock <= 0;
  const mainImage = imageUrl(images[selectedImage]) ?? imageUrl(images[0]) ?? imageUrl(data.image);

  const handleAddToCart = () => {
    // Guests get the auth modal; the pending callback completes the add
    // automatically once login/register succeeds
    if (!user) {
      openAuthModal(() =>
        addToCart.mutate({
          productId: data.id,
          variantId: activeVariant?.id,
          quantity,
        })
      );
      return;
    }
    addToCart.mutate({
      productId: data.id,
      variantId: activeVariant?.id,
      quantity,
    });
  };

  // Guests get the auth modal with the wishlist-add as the pending action;
  // logged-in users toggle add/remove directly
  const toggleWishlist = () => {
    if (!user) {
      openAuthModal(() =>
        addToWishlist.mutate({ productId: data.id, variantId: activeVariant?.id })
      );
      return;
    }
    if (wishlistItem) {
      removeFromWishlist.mutate(wishlistItem.id ?? wishlistItem.itemId);
    } else {
      addToWishlist.mutate({ productId: data.id, variantId: activeVariant?.id });
    }
  };

  const submitReview = (event) => {
    event.preventDefault();
    // Server enforces verified purchase; on success the form resets
    createReview.mutate(
      {
        rating: Number(reviewForm.rating),
        title: reviewForm.title || undefined,
        comment: reviewForm.comment,
      },
      {
        onSuccess: () =>
          setReviewForm({ rating: 5, title: "", comment: "" }),
      }
    );
  };

  // Absolute image URL for og:image / JSON-LD (assetUrl may return a
  // site-relative path when VITE_API_ORIGIN is unset)
  const absoluteImage = mainImage?.startsWith("http")
    ? mainImage
    : mainImage
      ? absoluteUrl(mainImage)
      : undefined;
  const productPath = `/products/${data.slug ?? slug}`;
  // Meta description: prefer the short description, fall back to the
  // full description truncated to ~160 chars
  const metaDescription = (
    data.shortDescription ??
    data.description ??
    `Buy ${data.name} at ${SITE_NAME}.`
  ).slice(0, 160);
  // schema.org Product structured data for rich results in search engines
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: data.name,
    description: metaDescription,
    image: absoluteImage ? [absoluteImage] : undefined,
    sku: data.sku ?? undefined,
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: {
      "@type": "Offer",
      url: absoluteUrl(productPath),
      priceCurrency: CURRENCY,
      price: String(price),
      availability: outOfStock
        ? "https://schema.org/OutOfStock"
        : "https://schema.org/InStock",
    },
    ...(data.ratingAvg != null && data.ratingCount != null
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(data.ratingAvg),
            reviewCount: Number(data.ratingCount),
          },
        }
      : {}),
  };

  return (
    <div className="flex flex-col gap-10">
      <Seo
        title={data.name}
        description={metaDescription}
        path={productPath}
        type="product"
        image={absoluteImage}
        jsonLd={productJsonLd}
      />

      {/* Left column: main image + thumbnail strip */}
      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="aspect-square w-full overflow-hidden rounded-xl bg-muted">
            {mainImage ? (
              <img src={mainImage} alt={data.name} className="size-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                No image
              </div>
            )}
          </div>
          {/* Thumbnail selector — only rendered when multiple images exist */}
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {images.map((image, index) => {
                const url = imageUrl(image);
                if (!url) return null;
                return (
                  <button
                    key={image.id ?? index}
                    type="button"
                    onClick={() => setSelectedImage(index)}
                    className={`size-16 shrink-0 overflow-hidden rounded-md border-2 ${
                      index === selectedImage ? "border-primary" : "border-transparent"
                    }`}
                  >
                    <img src={url} alt="" className="size-full object-cover" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {data.category?.name && <Badge variant="secondary">{data.category.name}</Badge>}
              {outOfStock && <Badge variant="secondary">Out of stock</Badge>}
            </div>
            <h1 className="mt-2 text-3xl font-bold">{data.name}</h1>
            {data.ratingAvg != null && (
              <p className="mt-1 text-sm text-muted-foreground">
                ★ {Number(data.ratingAvg).toFixed(1)}
                {data.ratingCount != null && ` · ${data.ratingCount} reviews`}
              </p>
            )}
          </div>

          <p className="text-3xl font-bold">{formatPrice(price)}</p>

          {data.shortDescription && (
            <p className="text-muted-foreground">{data.shortDescription}</p>
          )}
          {data.description && (
            <p className="whitespace-pre-line text-sm">{data.description}</p>
          )}

          {/* Variant picker — only for products with variants */}
          {variants.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="variant">
                Variant
              </label>
              <Select
                id="variant"
                value={activeVariant?.id ?? ""}
                onChange={(e) => setVariantId(e.target.value)}
              >
                {variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name ?? variant.sku ?? `Variant ${variant.id}`}
                    {variant.price != null && ` — ${formatPrice(variant.price)}`}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="quantity">
              Quantity
            </label>
            <Input
              id="quantity"
              type="number"
              min={1}
              max={LIMITS.MAX_QUANTITY_PER_ITEM}
              value={quantity}
              onChange={(e) =>
                setQuantity(Math.max(1, Math.min(LIMITS.MAX_QUANTITY_PER_ITEM, Number(e.target.value) || 1)))
              }
              className="w-28"
            />
          </div>

          {/* Purchase actions: add to cart + wishlist toggle */}
          <div className="flex flex-wrap gap-3">
            <Button onClick={handleAddToCart} disabled={outOfStock || addToCart.isPending}>
              <ShoppingCart className="size-4" />
              {outOfStock ? "Out of stock" : "Add to cart"}
            </Button>
            <Button variant="outline" onClick={toggleWishlist}>
              <Heart className={`size-4 ${wishlistItem ? "fill-current" : ""}`} />
              {wishlistItem ? "Saved" : "Wishlist"}
            </Button>
          </div>

          {stock != null && !outOfStock && (
            <p className="text-sm text-muted-foreground">
              {stock <= 10 ? `Only ${stock} left in stock` : "In stock"}
            </p>
          )}
        </div>
      </div>

      {/* Reviews: submit form (logged-in only) + paginated list */}
      <section>
        <h2 className="mb-4 text-xl font-bold">Reviews</h2>
        {user && (
          <Card className="mb-6">
            <CardContent className="p-5">
              <form onSubmit={submitReview} className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <label className="text-sm font-medium" htmlFor="rating">
                    Rating
                  </label>
                  <Select
                    id="rating"
                    value={reviewForm.rating}
                    onChange={(e) =>
                      setReviewForm((f) => ({ ...f, rating: e.target.value }))
                    }
                    className="w-24"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} ★
                      </option>
                    ))}
                  </Select>
                </div>
                <Input
                  placeholder="Title (optional)"
                  value={reviewForm.title}
                  onChange={(e) =>
                    setReviewForm((f) => ({ ...f, title: e.target.value }))
                  }
                />
                <Textarea
                  placeholder="Write your review…"
                  required
                  value={reviewForm.comment}
                  onChange={(e) =>
                    setReviewForm((f) => ({ ...f, comment: e.target.value }))
                  }
                />
                <Button type="submit" className="self-start" disabled={createReview.isPending}>
                  Submit review
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {reviews.isLoading ? (
          <PageLoader />
        ) : reviewList.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reviews yet.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {reviewList.map((review) => (
              <li key={review.id} className="rounded-xl border p-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{review.user?.name ?? "Customer"}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-sm">★ {review.rating}</span>
                    {review.status && <Badge variant="outline">{review.status}</Badge>}
                  </div>
                </div>
                {review.title && <p className="mt-1 font-medium">{review.title}</p>}
                <p className="mt-1 text-sm text-muted-foreground">{review.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm">
        <Link to="/products" className="text-primary underline">
          ← Back to products
        </Link>
      </p>
    </div>
  );
}
