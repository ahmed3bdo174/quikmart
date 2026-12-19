// Admin shipments page: paginated table where each row has a per-row status
// dropdown limited to legal transitions (SHIPMENT_STATUS_TRANSITIONS).
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import PageLoader from "@/components/common/PageLoader";
import ErrorState from "@/components/common/ErrorState";
import EmptyState from "@/components/common/EmptyState";
import StatusBadge from "@/components/common/StatusBadge";
import {
  useAdminShipments,
  useUpdateShipmentStatus,
} from "@/features/admin/shipments/useAdminShipments";
import { pickList, pickTotal } from "@/lib/utils";
import {
  SHIPMENT_STATUSES,
  SHIPMENT_STATUS_META,
  SHIPMENT_STATUS_TRANSITIONS,
  PAGE_SIZES,
} from "@/utils/constants";

export default function ShipmentsPage() {
  const [page, setPage] = useState(1);
  // Per-row pending status selections, keyed by shipment id — lets admins
  // stage changes before hitting Save
  const [statusDrafts, setStatusDrafts] = useState({});
  const shipments = useAdminShipments({ page });
  const updateStatus = useUpdateShipmentStatus();

  const shipmentList = pickList(shipments.data, "shipments", "items");
  const total = pickTotal(shipments.data);
  const totalPages = total != null ? Math.ceil(total / PAGE_SIZES.ADMIN_TABLE) : null;

  const setStatus = (id, status) =>
    setStatusDrafts((d) => ({ ...d, [id]: status }));

  // Submits the staged status for one shipment, clearing its draft on success
  const applyStatus = (shipment) => {
    const status = statusDrafts[shipment.id];
    if (!status) return;
    updateStatus.mutate(
      { id: shipment.id, status },
      {
        onSuccess: () =>
          setStatusDrafts((d) => ({ ...d, [shipment.id]: "" })),
      }
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <Helmet>
        <title>Shipments | Admin</title>
      </Helmet>
      <h1 className="text-2xl font-bold">Shipments</h1>

      {shipments.isLoading ? (
        <PageLoader />
      ) : shipments.isError ? (
        <ErrorState onRetry={() => shipments.refetch()} />
      ) : shipmentList.length === 0 ? (
        <EmptyState title="No shipments" description="Shipments are created for orders." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Shipment</th>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Carrier</th>
                  <th className="px-4 py-3 font-medium">Tracking</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shipmentList.map((shipment) => {
                  // Legal next statuses for this shipment's current status;
                  // falls back to all statuses for terminal/unknown states
                  const transitions =
                    SHIPMENT_STATUS_TRANSITIONS[shipment.status] ?? SHIPMENT_STATUSES;
                  return (
                    <tr key={shipment.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">#{shipment.id}</td>
                      <td className="px-4 py-3">
                        {shipment.order?.orderNumber
                          ? `#${shipment.order.orderNumber}`
                          : shipment.orderId
                            ? `#${shipment.orderId}`
                            : "—"}
                      </td>
                      <td className="px-4 py-3">{shipment.carrier ?? "—"}</td>
                      <td className="px-4 py-3">{shipment.trackingNumber ?? "—"}</td>
                      <td className="px-4 py-3">
                        <StatusBadge type="shipment" status={shipment.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Select
                            value={statusDrafts[shipment.id] ?? ""}
                            onChange={(e) => setStatus(shipment.id, e.target.value)}
                            className="h-8 w-40 text-xs"
                            aria-label="New shipment status"
                          >
                            <option value="">Change status…</option>
                            {transitions.map((s) => (
                              <option key={s} value={s}>
                                {SHIPMENT_STATUS_META[s]?.label ?? s}
                              </option>
                            ))}
                          </Select>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!statusDrafts[shipment.id] || updateStatus.isPending}
                            onClick={() => applyStatus(shipment)}
                          >
                            Save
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
