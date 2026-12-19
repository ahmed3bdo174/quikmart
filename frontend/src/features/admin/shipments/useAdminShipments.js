// Admin shipment hooks: list, detail, create, edit details, and status
// transitions. Status changes invalidate order caches too since shipment
// milestones drive order status server-side.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { shipmentsApi } from "@/api/shipments.api";
import { showError } from "@/utils/errors";
import { PAGE_SIZES } from "@/utils/constants";

// Query key for the admin shipment list under given params
export const adminShipmentsQueryKey = (params) => ["admin", "shipments", params];

// Paginated admin shipment list
export function useAdminShipments(params = {}, options = {}) {
  return useQuery({
    queryKey: adminShipmentsQueryKey(params),
    queryFn: ({ signal }) =>
      shipmentsApi.list({ limit: PAGE_SIZES.ADMIN_TABLE, ...params }, { signal }),
    placeholderData: (previous) => previous,
    ...options,
  });
}

// Single shipment detail
export function useShipment(id, options = {}) {
  return useQuery({
    queryKey: ["admin", "shipments", "detail", id],
    queryFn: ({ signal }) => shipmentsApi.get(id, { signal }),
    enabled: Boolean(id) && (options.enabled ?? true),
    ...options,
  });
}

// Shared mutation factory: invalidate shipment + order caches on success
const useShipmentMutation = (mutationFn, successMessage) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "shipments"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => showError(error, "Couldn't update shipment"),
  });
};

// Create a shipment for a processing order
export const useCreateShipment = () =>
  useShipmentMutation(shipmentsApi.create, "Shipment created");

// Update carrier name / tracking number ({ id, payload })
export const useUpdateShipmentDetails = () =>
  useShipmentMutation(
    ({ id, payload }) => shipmentsApi.updateDetails(id, payload),
    "Shipment updated"
  );

// Advance shipment status ({ id, status }) — may cascade to order status
export const useUpdateShipmentStatus = () =>
  useShipmentMutation(
    ({ id, status }) => shipmentsApi.updateStatus(id, status),
    "Shipment status updated"
  );
