// Account-page hooks: saved-address CRUD. Unlike cart, address mutations
// don't return the updated list, so they invalidate the addresses query.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addressesApi } from "@/api/addresses.api";
import { showError } from "@/utils/errors";

// Shared cache key for the address book
export const ADDRESSES_QUERY_KEY = ["addresses"];

// Fetches the user's saved addresses
export function useAddresses(options = {}) {
  return useQuery({
    queryKey: ADDRESSES_QUERY_KEY,
    queryFn: ({ signal }) => addressesApi.list({ signal }),
    ...options,
  });
}

// Shared mutation factory: invalidate the address list on success + toast
const useAddressMutation = (mutationFn, { successMessage }) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADDRESSES_QUERY_KEY });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't save address"),
  });
};

// Add a new saved address
export function useCreateAddress() {
  return useAddressMutation(addressesApi.create, {
    successMessage: "Address added",
  });
}

// Update an existing address ({ id, payload })
export function useUpdateAddress() {
  return useAddressMutation(
    ({ id, payload }) => addressesApi.update(id, payload),
    { successMessage: "Address updated" }
  );
}

// Mark an address as the default shipping address
export function useSetDefaultAddress() {
  return useAddressMutation(addressesApi.setDefault, {
    successMessage: "Default address updated",
  });
}

// Delete an address (custom mutation — same invalidation, no shared factory)
export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addressesApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADDRESSES_QUERY_KEY });
      toast.success("Address deleted");
    },
    onError: (error) => showError(error, "Couldn't delete address"),
  });
}
