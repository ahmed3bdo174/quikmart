// Admin product-management hooks: list/detail queries plus mutations for
// products, variants, and images. All mutations invalidate BOTH admin and
// public product caches so the storefront reflects changes immediately.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { productsApi } from "@/api/products.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query key for the admin product list under given params
export const adminProductsQueryKey = (params) => ["admin", "products", params];

// Paginated admin product list
export function useAdminProducts(params = {}, options = {}) {
  return useQuery({
    queryKey: adminProductsQueryKey(params),
    queryFn: ({ signal }) =>
      productsApi.list({ limit: PAGE_SIZES.ADMIN_TABLE, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Single product for the admin edit form, fetched by slug (the admin UI
// routes on slug). The number branch is a defensive fallback.
export function useAdminProduct(idOrSlug, options = {}) {
  return useQuery({
    queryKey: ["admin", "products", "detail", idOrSlug],
    queryFn: ({ signal }) =>
      typeof idOrSlug === "number"
        ? productsApi.getBySlug(String(idOrSlug), {}, { signal })
        : productsApi.getBySlug(idOrSlug, {}, { signal }),
    enabled: Boolean(idOrSlug) && (options.enabled ?? true),
    ...options,
  });
}

// Shared mutation factory: invalidate admin + public product caches
const useProductMutation = (mutationFn, successMessage) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't save product"),
  });
};

// Create a product
export const useCreateProduct = () =>
  useProductMutation(productsApi.create, "Product created");

// Update a product ({ id, payload })
export const useUpdateProduct = () =>
  useProductMutation(
    ({ id, payload }) => productsApi.update(id, payload),
    "Product updated"
  );

// Delete a product by id
export const useDeleteProduct = () =>
  useProductMutation(productsApi.remove, "Product deleted");

// ---- Variant mutations ({ productId, variantId?, payload }) ----
export const useAddVariant = () =>
  useProductMutation(
    ({ productId, payload }) => productsApi.addVariant(productId, payload),
    "Variant added"
  );

// Update a variant's fields
export const useUpdateVariant = () =>
  useProductMutation(
    ({ productId, variantId, payload }) =>
      productsApi.updateVariant(productId, variantId, payload),
    "Variant updated"
  );

// Remove a variant from a product
export const useRemoveVariant = () =>
  useProductMutation(
    ({ productId, variantId }) =>
      productsApi.removeVariant(productId, variantId),
    "Variant removed"
  );

// ---- Image mutations ({ productId, imageId?, files?, variantId? }) ----
// Upload one or more image files, optionally attached to a variant
export const useUploadProductImages = () =>
  useProductMutation(
    ({ productId, files, variantId }) =>
      productsApi.addImages(productId, files, { variantId }),
    "Images uploaded"
  );

// Mark an image as the product's primary image
export const useSetPrimaryImage = () =>
  useProductMutation(
    ({ productId, imageId }) =>
      productsApi.setPrimaryImage(productId, imageId),
    "Primary image updated"
  );

// Delete an image from a product
export const useRemoveProductImage = () =>
  useProductMutation(
    ({ productId, imageId }) => productsApi.removeImage(productId, imageId),
    "Image removed"
  );
