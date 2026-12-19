// Live search across products, categories, and the signed-in customer's orders.
// Used in both the desktop header and the mobile menu.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Search } from "lucide-react";
import { useProducts, useCategories } from "@/features/catalog/useCatalog";
import { useOrders } from "@/features/orders/useOrders";
import { useAuth } from "@/features/auth/useAuth";
import { useDebounce } from "@/hooks/useDebounce";
import { useUiStore } from "@/stores/ui.store";
import { pickList, cn } from "@/lib/utils";
import { assetUrl } from "@/api/client";
import { formatPrice, formatPriceRange } from "@/utils/formatPrice";

const SEARCH_DEBOUNCE_MS = 400;
const SEARCH_LIMIT = 6;
const MIN_QUERY_LENGTH = 2;

// Result row image: normalized `image` first, then raw API fallbacks
const resultImage = (p) =>
  assetUrl(p.image ?? p.imageUrl ?? p.images?.[0]?.url ?? p.images?.[0]?.path);

// Single price when known, otherwise the variant min–max range
const resultPrice = (p) =>
  p.price != null ? formatPrice(p.price) : formatPriceRange(p.minPrice, p.maxPrice);

export default function ProductSearch({ className, autoFocus = false }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [placeholderCategoryIndex, setPlaceholderCategoryIndex] = useState(0);
  const navigate = useNavigate();
  const { user } = useAuth();
  // Close the mobile nav menu when a result navigates away
  const { setMobileMenuOpen } = useUiStore();

  const placeholderCategories = useCategories({}, { staleTime: 5 * 60 * 1000 });
  const placeholderCategoryNames = useMemo(
    () =>
      pickList(placeholderCategories.data, "categories", "items")
        .map((category) => category.name)
        .filter(Boolean),
    [placeholderCategories.data]
  );
  const placeholderCategory = placeholderCategoryNames.length
    ? placeholderCategoryNames[
        placeholderCategoryIndex % placeholderCategoryNames.length
      ]
    : "products";

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;
    if (placeholderCategoryNames.length < 2 || prefersReducedMotion) return;

    const intervalId = window.setInterval(() => {
      setPlaceholderCategoryIndex(
        (index) => (index + 1) % placeholderCategoryNames.length
      );
    }, 2800);
    return () => window.clearInterval(intervalId);
  }, [placeholderCategoryNames]);

  const debounced = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);
  const searchActive = open && debounced.length >= MIN_QUERY_LENGTH;
  // Memoized params keep the React Query key stable between renders
  const params = useMemo(
    () => ({ q: debounced, limit: SEARCH_LIMIT, sort: "newest" }),
    [debounced]
  );
  const categoryParams = useMemo(() => ({ q: debounced }), [debounced]);
  const orderParams = useMemo(
    () => ({ search: debounced, limit: SEARCH_LIMIT }),
    [debounced]
  );
  const products = useProducts(params, { enabled: searchActive });
  const categories = useCategories(categoryParams, { enabled: searchActive });
  const orders = useOrders(orderParams, {
    enabled: searchActive && Boolean(user),
    queryKey: ["orders", "search", user?.id, orderParams],
    placeholderData: undefined,
  });
  const productItems = pickList(products.data, "products", "items");
  const categoryItems = pickList(categories.data, "categories", "items");
  const orderItems = pickList(orders.data, "orders", "items");
  const searching =
    searchActive &&
    (products.isFetching ||
      categories.isFetching ||
      (Boolean(user) && orders.isFetching));
  const hasResults =
    productItems.length > 0 ||
    categoryItems.length > 0 ||
    (Boolean(user) && orderItems.length > 0);

  const goToResults = (event) => {
    event.preventDefault();
    const q = query.trim();
    setOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  };

  const openProduct = (slug) => {
    setOpen(false);
    setMobileMenuOpen(false);
    navigate(`/products/${slug}`);
  };

  const openCategory = (slug) => {
    setOpen(false);
    setMobileMenuOpen(false);
    navigate(`/categories/${slug}`);
  };

  const openOrder = (id) => {
    setOpen(false);
    setMobileMenuOpen(false);
    navigate(`/orders/${id}`);
  };

  const showDropdown = searchActive;

  return (
    <form onSubmit={goToResults} className={cn("relative w-full", className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            e.currentTarget.blur();
          }
        }}
        placeholder={`Search for ${placeholderCategory}…`}
        autoComplete="off"
        autoFocus={autoFocus}
        aria-label={
          user
            ? "Search products, categories, and orders"
            : "Search products and categories"
        }
        aria-expanded={showDropdown}
        className="h-9 w-full rounded-lg border border-input bg-transparent ps-9 pe-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />

      {/* Results dropdown: backdrop catches outside clicks to close */}
      {showDropdown && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg">
            {searching ? (
              <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Searching…
              </div>
            ) : !hasResults ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                No results found for “{debounced}”.
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto py-1">
                {productItems.length > 0 && (
                  <section>
                    <h2 className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Products
                    </h2>
                    <ul>
                      {productItems.map((product) => {
                        const image = resultImage(product);
                        const slug = product.slug ?? product.id;
                        return (
                          <li key={product.id}>
                            <button
                              type="button"
                              onClick={() => openProduct(slug)}
                              className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-accent"
                            >
                              <span className="size-11 shrink-0 overflow-hidden rounded-md bg-muted">
                                {image ? (
                                  <img
                                    src={image}
                                    alt=""
                                    className="size-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="flex size-full items-center justify-center text-[10px] text-muted-foreground">
                                    No img
                                  </span>
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">
                                  {product.name ?? product.title}
                                </span>
                                {product.ratingAvg != null && (
                                  <span className="text-xs text-muted-foreground">
                                    ★ {Number(product.ratingAvg).toFixed(1)}
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 text-sm font-semibold">
                                {resultPrice(product)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
                {categoryItems.length > 0 && (
                  <section className="border-t py-1">
                    <h2 className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Categories
                    </h2>
                    <ul>
                      {categoryItems.map((category) => (
                        <li key={category.id}>
                          <button
                            type="button"
                            onClick={() => openCategory(category.slug)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                          >
                            <span className="truncate font-medium">{category.name}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {category.productCount} products
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {Boolean(user) && orderItems.length > 0 && (
                  <section className="border-t py-1">
                    <h2 className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Your orders
                    </h2>
                    <ul>
                      {orderItems.map((order) => (
                        <li key={order.id}>
                          <button
                            type="button"
                            onClick={() => openOrder(order.id)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                          >
                            <span className="truncate font-medium">
                              Order #{order.orderNumber ?? order.id}
                            </span>
                            <span className="shrink-0 text-xs capitalize text-muted-foreground">
                              {order.status}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
            {/* Always offer the full results page as the last row */}
            <button
              type="submit"
              className="block w-full border-t px-4 py-2.5 text-center text-sm font-medium text-primary transition-colors hover:bg-accent"
            >
              See all product results for “{debounced}”
            </button>
          </div>
        </>
      )}
    </form>
  );
}
