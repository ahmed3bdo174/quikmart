// Admin category management hooks. Mutations invalidate BOTH the admin list
// and the public "categories" cache so storefront nav stays in sync.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { categoriesApi } from "@/api/categories.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query key for the admin category list under given params
export const adminCategoriesQueryKey = (params) => ["admin", "categories", params];

// Paginated admin category list
export function useAdminCategories(params = {}, options = {}) {
  return useQuery({
    queryKey: adminCategoriesQueryKey(params),
    queryFn: ({ signal }) =>
      categoriesApi.list({ limit: PAGE_SIZES.ADMIN_TABLE, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Shared mutation factory: invalidate admin + public category caches
const useCategoryMutation = (mutationFn, successMessage) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't save category"),
  });
};

// Create a category
export const useCreateCategory = () =>
  useCategoryMutation(categoriesApi.create, "Category created");

// Update a category ({ id, payload })
export const useUpdateCategory = () =>
  useCategoryMutation(
    ({ id, payload }) => categoriesApi.update(id, payload),
    "Category updated"
  );

// Delete a category by id
export const useDeleteCategory = () =>
  useCategoryMutation(categoriesApi.remove, "Category deleted");
