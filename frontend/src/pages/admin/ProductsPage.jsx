// Admin products list: searchable, paginated table with edit links and
// delete (confirm-gated). "New product" navigates to the form page.
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import { useAdminProducts, useDeleteProduct } from "@/features/admin/products/useAdminProducts";
import { formatPrice } from "@/utils/formatPrice";
import { pickList, pickTotal } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { PAGE_SIZES } from "@/utils/constants";
import { assetUrl } from "@/api/client";

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const debouncedSearch = useDebounce(search, 400);
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  // Query params for the admin product list
  const params = {
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    page,
  };
  const products = useAdminProducts(params);
  const deleteProduct = useDeleteProduct();

  const productList = pickList(products.data, "products", "items");
  const total = pickTotal(products.data);
  const totalPages = total != null ? Math.ceil(total / PAGE_SIZES.ADMIN_TABLE) : null;

  const setPage = (next) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", String(next));
    setSearchParams(params);
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Products | Admin</title>
      </Helmet>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Products</h1>
          {total != null && (
            <p className="text-sm text-muted-foreground">{total} products</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Search products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56"
          />
          <Button asChild>
            <Link to="/admin/products/new">
              <Plus className="size-4" /> New product
            </Link>
          </Button>
        </div>
      </div>

      {products.isLoading ? (
        <PageLoader />
      ) : products.isError ? (
        <ErrorState onRetry={() => products.refetch()} />
      ) : productList.length === 0 ? (
        <EmptyState title="No products" description="Create your first product to get started." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Stock</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {productList.map((product) => {
                  // First image as thumbnail; tolerates string/object shapes
                  const image = product.images?.[0];
                  const imageUrl = assetUrl(
                    typeof image === "string" ? image : image?.url ?? image?.path ?? product.image
                  );
                  return (
                    <tr key={product.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="size-10 shrink-0 overflow-hidden rounded-md bg-muted">
                            {imageUrl && (
                              <img src={imageUrl} alt="" className="size-full object-cover" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-48 truncate font-medium">{product.name}</p>
                            <p className="text-xs text-muted-foreground">{product.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{product.category?.name ?? "—"}</td>
                      <td className="px-4 py-3">{formatPrice(product.price ?? product.minPrice)}</td>
                      <td className="px-4 py-3">{product.stock ?? "—"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={product.isActive === false ? "secondary" : "default"}>
                          {product.isActive === false ? "Inactive" : "Active"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" asChild aria-label="Edit">
                            <Link to={`/admin/products/${product.slug ?? product.id}`}>
                              <Pencil className="size-4" />
                            </Link>
                          </Button>
                          {/* Delete requires an explicit confirm dialog */}
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete"
                            onClick={() => {
                              if (window.confirm(`Delete "${product.name}"?`)) {
                                deleteProduct.mutate(product.id);
                              }
                            }}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages != null && totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
