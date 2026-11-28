import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Eye, Thermometer, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { useWalletStore } from "@/store/useWalletStore";
import { daysUntil, formatDate, formatTemp } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function LogisticsInventoryPage() {
  const navigate = useNavigate();
  const { address } = useWalletStore();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", "owner", address],
    queryFn: () => api.getBatches({ owner: address || undefined }),
    enabled: Boolean(address),
  });

  if (isLoading) return <LoadingState rows={4} />;
  if (isError) return <ErrorState message="Failed to load facility inventory." onRetry={() => void refetch()} />;

  const sorted = [...(data?.batches || [])].sort(
    (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime(),
  );

  const columns: ColumnDef<any>[] = [
    {
      key: "batchId",
      header: "Batch",
      sortable: true,
      render: (b) => <span className="font-mono font-bold text-primary">#{b.batchId}</span>,
    },
    {
      key: "drug",
      header: "Medicine",
      sortable: true,
      sortValue: (b) => b.drug?.name || "",
      render: (b) => (
        <div>
          <p className="font-semibold text-foreground">{b.drug?.name}</p>
          <p className="text-xs text-muted-foreground">{b.drug?.storageConditions}</p>
        </div>
      ),
    },
    {
      key: "remainingQuantity",
      header: "Stock",
      sortable: true,
      render: (b) => (
        <span className="font-mono text-xs font-semibold">
          {b.remainingQuantity} / {b.quantity}
        </span>
      ),
    },
    {
      key: "compliance",
      header: "Cold-Chain",
      render: (b) =>
        b.hasBreach ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger">
            <AlertTriangle className="h-3.5 w-3.5" /> Breach Logged
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> {formatTemp(b.minTemp)}–{formatTemp(b.maxTemp)}
          </span>
        ),
    },
    {
      key: "expiryDate",
      header: "Expiry (FEFO)",
      sortable: true,
      sortValue: (b) => new Date(b.expiryDate).getTime(),
      render: (b) => {
        const d = daysUntil(b.expiryDate);
        return (
          <span className={`text-xs font-medium ${d <= 30 ? "text-warning font-bold" : ""}`}>
            {formatDate(b.expiryDate)} ({d > 0 ? `${d}d` : "Expired"})
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (b) => <StatusBadge status={b.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (b) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => navigate(`/batches/${b.batchId}`)}>
            <Eye className="h-3.5 w-3.5" /> Details
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/logistics/tracking?batchId=${b.batchId}`)}
          >
            <Thermometer className="h-3.5 w-3.5" /> Log Temp
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Facility Inventory (FEFO Expiry Sorted)
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Batches currently held in custody by your organization, prioritized by First-Expired
          First-Out with live cold-chain compliance indicators.
        </p>
      </div>

      <DataTable
        data={sorted}
        columns={columns}
        onRowClick={(b) => navigate(`/batches/${b.batchId}`)}
        searchPlaceholder="Search inventory by batch ID or medicine…"
        searchFields={(b) => `${b.batchId} ${b.drug?.name} ${b.status}`}
        emptyTitle="No Stock Held Yet"
        emptyDescription="Accept an incoming shipment to view batches in your facility inventory."
      />
    </div>
  );
}
