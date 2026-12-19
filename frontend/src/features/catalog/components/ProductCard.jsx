// Product grid card: image, name, price (or price range for variant
// products), stock badge, and rating. Whole card links to the product page.
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { formatPrice, formatPriceRange } from "@/utils/formatPrice";
import { assetUrl } from "@/api/client";
import { pickList } from "@/lib/utils";
import { responsiveImageProps } from "@/utils/responsiveImage";

// Resolves the display image URL: first image's url/path, tolerating both
// string and object shapes, then falls back to product.image
const productImage = (product) => {
  const images = pickList(product?.images, "images");
  const first = images[0];
  const path =
    typeof first === "string" ? first : first?.url ?? first?.path ?? product?.image;
  return assetUrl(path);
};

// Single price when the product has one; min–max range for variant products
function productPrice(product) {
  if (product?.price != null) return formatPrice(product.price);
  return formatPriceRange(product?.minPrice, product?.maxPrice);
}

export default function ProductCard({ product }) {
  const image = productImage(product);
  const price = productPrice(product);
  // Out of stock when stock is known, <= 0, and the API didn't flag inStock
  const outOfStock =
    product?.stock != null && product.stock <= 0 && product?.inStock !== true;

  return (
    <Link to={`/products/${product.slug ?? product.id}`} className="group relative">
      <Card className="overflow-hidden transition-all duration-300 group-hover:shadow-lg motion-safe:group-hover:-translate-y-1">
        {outOfStock && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <span className="absolute left-1/2 top-1/2 w-[220%] -translate-x-1/2 -translate-y-1/2 rotate-[-45deg] border-y-2 border-white bg-red-600 py-3 text-center text-sm font-bold uppercase tracking-wider text-white shadow-lg">
              Out of Stock
            </span>
          </div>
        )}
        <div className="aspect-square w-full overflow-hidden bg-muted">
          {image ? (
            <img
              src={image}
              {...responsiveImageProps(
                image,
                "(min-width: 1312px) 300px, (min-width: 1024px) calc((100vw - 80px) / 4), (min-width: 640px) calc((100vw - 64px) / 3), calc(50vw - 24px)"
              )}
              alt={product.name}
              className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-muted-foreground">
              No image
            </div>
          )}
        </div>
        <CardContent className="flex flex-col gap-1 p-4">
          <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{price}</span>
          </div>
          {product?.ratingAvg != null && (
            <p className="text-xs text-muted-foreground">
              ★ {Number(product.ratingAvg).toFixed(1)}
              {product.ratingCount != null && ` (${product.ratingCount})`}
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
