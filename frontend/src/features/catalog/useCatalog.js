// Catalog data hooks: products, product detail, categories. Query keys are
// exported so mutations/invalidations elsewhere can target them precisely.
import { useQuery } from "@tanstack/react-query";
import { productsApi } from "@/api/products.api";
import { categoriesApi } from "@/api/categories.api";
import { PAGE_SIZES } from "@/utils/constants";

// Query-key factories — params object identity matters, callers should
// memoize params (e.g. from useSearchParams) for stable caching
export const productsQueryKey = (params) => ["products", params];
export const productQueryKey = (slug) => ["products", "detail", slug];
export const categoriesQueryKey = ["categories"];
export const categoryQueryKey = (slug) => ["categories", slug];

// Paginated/filtered product list. placeholderData keeps the previous page
// visible while the next loads (smooth pagination UX).
export function useProducts(params = {}, options = {}) {
  return useQuery({
    queryKey: productsQueryKey(params),
    queryFn: ({ signal }) => productsApi.list(params, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Single product by slug; disabled until a slug is available
export function useProduct(slug, params = {}, options = {}) {
  return useQuery({
    queryKey: [...productQueryKey(slug), params],
    queryFn: ({ signal }) => productsApi.getBySlug(slug, params, { signal }),
    enabled: Boolean(slug) && (options.enabled ?? true),
    ...options,
  });
}

// Category list (optionally filtered, e.g. active-only)
export function useCategories(params = {}, options = {}) {
  return useQuery({
    queryKey: [...categoriesQueryKey, params],
    queryFn: ({ signal }) => categoriesApi.list(params, { signal }),
    ...options,
  });
}

// Single category by slug
export function useCategory(slug, params = {}, options = {}) {
  return useQuery({
    queryKey: [...categoryQueryKey(slug), params],
    queryFn: ({ signal }) => categoriesApi.getBySlug(slug, params, { signal }),
    enabled: Boolean(slug) && (options.enabled ?? true),
    ...options,
  });
}

// Sensible defaults for product listing queries (page size etc.)
export const defaultProductParams = (overrides = {}) => ({
  limit: PAGE_SIZES.PRODUCTS,
  ...overrides,
});
