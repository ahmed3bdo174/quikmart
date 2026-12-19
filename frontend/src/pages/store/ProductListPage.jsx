// Product listing page: serves both /products and /categories/:slug. Search
// (debounced), sort, category filter, and pagination are all synced to the
// URL query string so results are shareable/bookmarkable.
import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Seo from "@/components/common/Seo";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import ProductCard from "@/features/catalog/components/ProductCard";
import {
  useProducts,
  useCategories,
  defaultProductParams,
} from "@/features/catalog/useCatalog";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { PRODUCT_SORT_OPTIONS, PAGE_SIZES } from "@/utils/constants";
import { pickList, pickTotal } from "@/lib/utils";

export default function ProductListPage() {
  // :slug param present => this is a category listing
  const { slug: categorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  // Sort and page live in the URL
  const sort = searchParams.get("sort") ?? "newest";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const query = searchParams.get("q")?.trim() ?? "";

  // Memoized query params — stable identity keeps the query key stable
  const params = useMemo(
    () =>
      defaultProductParams({
        ...(categorySlug ? { category: categorySlug } : {}),
        ...(query ? { q: query } : {}),
        sort,
        page,
      }),
    [categorySlug, query, sort, page]
  );

  const products = useProducts(params);
  const categories = useCategories();

  const productList = pickList(products.data, "products", "items");
  const total = pickTotal(products.data);
  const totalPages = total != null ? Math.ceil(total / PAGE_SIZES.PRODUCTS) : null;
  const categoryList = pickList(categories.data, "categories");
  // Resolve the category name for the heading when on a category route
  const activeCategory = categoryList.find((c) => c.slug === categorySlug);

  // Writes filter changes back to the URL; any change other than `page`
  // resets pagination to page 1
  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value == null || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    if (!("page" in updates)) next.delete("page");
    setSearchParams(next);
  };

  return (
    <div className="flex flex-col gap-6">
      <Seo
        title={activeCategory ? activeCategory.name : "Products"}
        description={
          activeCategory
            ? `Shop ${activeCategory.name} at QuikMart — quality products, fast delivery, and easy checkout.`
            : undefined
        }
        path={categorySlug ? `/categories/${categorySlug}` : "/products"}
      />

      {/* Sort controls only */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {activeCategory ? activeCategory.name : "Products"}
          </h1>
          {total != null && (
            <p className="text-sm text-muted-foreground">{total} products</p>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Select
            value={sort}
            onChange={(e) => updateParams({ sort: e.target.value })}
            className="sm:w-52"
            aria-label="Sort products"
          >
            {PRODUCT_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Category quick-filter chips — hidden when already inside a category */}
      {!categorySlug && categoryList.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/products">
              All
            </Link>
          </Button>
          {categoryList.map((category) => (
            <Button key={category.id} variant="outline" size="sm" asChild>
              <Link to={`/categories/${category.slug}`}>
                {category.name}
              </Link>
            </Button>
          ))}
        </div>
      )}

      {products.isLoading ? (
        <PageLoader />
      ) : products.isError ? (
        <ErrorState onRetry={() => products.refetch()} />
      ) : productList.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Try adjusting your search or filters."
        />
      ) : (
        <>
          <div className="stagger-children grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {productList.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          {totalPages != null && totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => updateParams({ page: page - 1 })}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: page + 1 })}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
