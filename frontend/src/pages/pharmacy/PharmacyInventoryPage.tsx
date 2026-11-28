import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Eye, Pill } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { buildUnitMerkleTree } from "@shared/merkle";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { daysUntil, formatDate } from "@/lib/utils";
import { Button, Card, DialogModal } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function PharmacyInventoryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { address, signer } = useWalletStore();
  const { executeTx } = useTxStore();

  const [dispenseBatchId, setDispenseBatchId] = useState<number | null>(null);
  const [selectedSerials, setSelectedSerials] = useState<string[]>([]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", "owner", address],
    queryFn: () => api.getBatches({ owner: address || undefined }),
    enabled: Boolean(address),
  });

  const { data: dispenseDetail, isLoading: loadingDetail } = useQuery({
    queryKey: ["batch-detail", dispenseBatchId],
    queryFn: () => api.getBatchDetail(dispenseBatchId!),
    enabled: Boolean(dispenseBatchId),
  });

  const batches = data?.batches || [];
  const lowStock = batches.filter(
    (b: any) =>
      b.remainingQuantity > 0 &&
      b.remainingQuantity <= Math.max(3, Math.ceil(b.quantity * 0.25)) &&
      b.status !== "Recalled" &&
      b.status !== "Expired",
  );
  const nearExpiry = batches.filter(
    (b: any) => daysUntil(b.expiryDate) <= 30 && b.remainingQuantity > 0 && b.status !== "Recalled",
  );

  const toggleSerial = (serial: string) => {
    setSelectedSerials((prev) =>
      prev.includes(serial) ? prev.filter((s) => s !== serial) : [...prev, serial],
    );
  };

  const handleDispense = async () => {
    if (!signer || !dispenseBatchId || !selectedSerials.length || !dispenseDetail?.batch) return;
    const allSerials: string[] = dispenseDetail.batch.unitSerials || [];
    const tree = buildUnitMerkleTree(dispenseBatchId, allSerials);
    const proofs = selectedSerials.map((s) => tree.getProof(s));

    const res = await executeTx(
      `Dispense ${selectedSerials.length} Unit(s) — Batch #${dispenseBatchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.dispenseUnits(BigInt(dispenseBatchId), selectedSerials, proofs);
      },
      {
        successMessage: `Dispensed ${selectedSerials.length} Merkle-verified unit(s) on-chain. Double-dispensing is permanently blocked.`,
      },
    );

    if (res) {
      setSelectedSerials([]);
      setDispenseBatchId(null);
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
      await queryClient.invalidateQueries({ queryKey: ["batch-detail", dispenseBatchId] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
    }
  };

  if (isLoading) return <LoadingState rows={4} />;
  if (isError) return <ErrorState message="Failed to load pharmacy inventory." onRetry={() => void refetch()} />;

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
          <p className="text-xs text-muted-foreground">{b.drug?.dosageForm} • {b.drug?.strength}</p>
        </div>
      ),
    },
    {
      key: "remainingQuantity",
      header: "Available Units",
      sortable: true,
      render: (b) => (
        <span className="font-mono text-sm font-bold text-foreground">
          {b.remainingQuantity} <span className="text-xs font-normal text-muted-foreground">/ {b.quantity}</span>
        </span>
      ),
    },
    {
      key: "expiryDate",
      header: "Expiry",
      sortable: true,
      render: (b) => {
        const d = daysUntil(b.expiryDate);
        return (
          <span className={`text-xs ${d <= 30 ? "font-bold text-warning" : "text-muted-foreground"}`}>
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
      render: (b) => {
        const canDispense =
          (b.status === "ReceivedByPharmacy" || b.status === "PartiallyDispensed") &&
          b.remainingQuantity > 0 &&
          daysUntil(b.expiryDate) > 0;
        return (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/batches/${b.batchId}`)}>
              <Eye className="h-3.5 w-3.5" /> Details
            </Button>
            {canDispense && (
              <Button
                size="sm"
                variant="success"
                onClick={() => {
                  setDispenseBatchId(b.batchId);
                  setSelectedSerials([]);
                }}
              >
                <Pill className="h-3.5 w-3.5" /> Dispense Units
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const unitStates: { serial: string; valid: boolean; dispensed: boolean }[] =
    dispenseDetail?.batch?.unitStates || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Pharmacy Inventory & Merkle Unit Dispensing
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Dispense individual serialized units to patients with cryptographic Merkle proofs so no
          unit serial can ever be dispensed twice.
        </p>
      </div>

      {(lowStock.length > 0 || nearExpiry.length > 0) && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {lowStock.length > 0 && (
            <Card className="border-warning/40 bg-warning/10 py-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Low-Stock Alert ({lowStock.length} batch{lowStock.length > 1 ? "es" : ""})
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {lowStock.map((b: any) => `#${b.batchId} (${b.drug?.name}: ${b.remainingQuantity} left)`).join(" • ")}
              </p>
            </Card>
          )}
          {nearExpiry.length > 0 && (
            <Card className="border-danger/35 bg-danger/10 py-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-red-900 dark:text-red-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Near-Expiry Alert ({nearExpiry.length} batch{nearExpiry.length > 1 ? "es" : ""})
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {nearExpiry.map((b: any) => `#${b.batchId} (${formatDate(b.expiryDate)})`).join(" • ")}
              </p>
            </Card>
          )}
        </div>
      )}

      <DataTable
        data={batches}
        columns={columns}
        onRowClick={(b) => navigate(`/batches/${b.batchId}`)}
        searchPlaceholder="Search pharmacy stock by batch ID or medicine…"
        searchFields={(b) => `${b.batchId} ${b.drug?.name} ${b.status}`}
        emptyTitle="No Pharmacy Inventory Yet"
        emptyDescription="Verify and accept incoming wholesaler shipments to dispense medicines."
      />

      {/* Dispense Merkle Units Modal */}
      <DialogModal
        open={Boolean(dispenseBatchId)}
        onClose={() => setDispenseBatchId(null)}
        title={`Dispense Verified Units — Batch #${dispenseBatchId}`}
        description="Select one or more sealed unit serials below. Client-side Merkle proofs will be verified on-chain."
        maxWidth="max-w-2xl"
      >
        {loadingDetail ? (
          <LoadingState rows={2} />
        ) : (
          <div className="space-y-4">
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {unitStates.map((u) => {
                const checked = selectedSerials.includes(u.serial);
                return (
                  <button
                    key={u.serial}
                    type="button"
                    disabled={u.dispensed || !u.valid}
                    onClick={() => toggleSerial(u.serial)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-all ${
                      u.dispensed
                        ? "cursor-not-allowed border-border bg-muted/50 opacity-55"
                        : checked
                          ? "border-primary bg-primary/10 font-semibold"
                          : "border-border bg-background hover:border-primary/40"
                    }`}
                  >
                    <span className="font-mono">{u.serial}</span>
                    {u.dispensed ? (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        Dispensed
                      </span>
                    ) : checked ? (
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                    ) : (
                      <span className="text-[10px] text-success font-semibold">Sealed</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
                Selected: <strong className="text-foreground">{selectedSerials.length}</strong> unit(s)
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setDispenseBatchId(null)}>
                  Cancel
                </Button>
                <Button
                  variant="success"
                  disabled={selectedSerials.length === 0 || !signer}
                  onClick={() => void handleDispense()}
                >
                  <Pill className="h-4 w-4" /> Dispense {selectedSerials.length || ""} On-Chain
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogModal>
    </div>
  );
}
