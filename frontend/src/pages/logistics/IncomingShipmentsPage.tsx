import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Eye, ShieldCheck, Truck, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatDate, formatTemp } from "@/lib/utils";
import { Button, Card, DialogModal, Input, Label } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

export function IncomingShipmentsPage() {
  const queryClient = useQueryClient();
  const { address, signer } = useWalletStore();
  const { executeTx } = useTxStore();

  const [checks, setChecks] = useState<Record<number, { seal: boolean; temp: boolean; docs: boolean }>>({});
  const [rejectBatch, setRejectBatch] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", "incoming", address],
    queryFn: () => api.getBatches({ pendingTo: address || undefined }),
    enabled: Boolean(address),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["batches"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const getCheck = (id: number) => checks[id] || { seal: true, temp: true, docs: true };

  const handleAccept = async (batch: any) => {
    if (!signer) return;
    const res = await executeTx(
      `Accept Custody — Batch #${batch.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.acceptTransfer(BigInt(batch.batchId));
      },
      { successMessage: `Custody of Batch #${batch.batchId} transferred to your facility on-chain.` },
    );
    if (res) await refresh();
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer || !rejectBatch || !rejectReason.trim()) return;
    const res = await executeTx(
      `Reject Shipment — Batch #${rejectBatch.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.rejectTransfer(BigInt(rejectBatch.batchId), rejectReason.trim());
      },
      { successMessage: `Shipment #${rejectBatch.batchId} rejected and quarantined on-chain.` },
    );
    if (res) {
      setRejectBatch(null);
      setRejectReason("");
      await refresh();
    }
  };

  if (isLoading) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Failed to load incoming shipments." onRetry={() => void refetch()} />;

  const incoming = data?.batches || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Incoming Shipments
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect physical seal, cold-chain logs, and documentation before completing Step 2 of the
          on-chain custody handshake.
        </p>
      </div>

      {incoming.length === 0 ? (
        <EmptyState
          title="No Incoming Shipments"
          description="There are currently no in-transit batches awaiting custody acceptance at your facility."
          icon={Truck}
        />
      ) : (
        <div className="space-y-4">
          {incoming.map((b: any) => {
            const c = getCheck(b.batchId);
            const allChecked = c.seal && c.temp && c.docs;
            return (
              <Card key={b.batchId} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-primary">
                        Batch #{b.batchId}
                      </span>
                      <h2 className="text-base font-bold text-foreground">{b.drug?.name}</h2>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      From: <strong>{b.ownerInfo?.name || b.currentOwner}</strong> • Qty:{" "}
                      <strong>{b.remainingQuantity}</strong> units • Safe Range:{" "}
                      {formatTemp(b.minTemp)} – {formatTemp(b.maxTemp)} • Exp:{" "}
                      {formatDate(b.expiryDate)}
                    </p>
                  </div>
                  <Link to={`/batches/${b.batchId}`}>
                    <Button size="sm" variant="outline">
                      <Eye className="h-3.5 w-3.5" /> Inspect Full Record
                    </Button>
                  </Link>
                </div>

                {/* Condition Inspection Checklist */}
                <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                  <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Pre-Acceptance Condition
                    Checklist
                  </p>
                  <div className="flex flex-wrap gap-4 text-xs">
                    {[
                      { key: "seal" as const, label: "Tamper-evident seal intact" },
                      { key: "temp" as const, label: "Cold-chain telemetry verified" },
                      { key: "docs" as const, label: "CoA & quantity match manifest" },
                    ].map((item) => (
                      <label key={item.key} className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={c[item.key]}
                          onChange={(e) =>
                            setChecks((prev) => ({
                              ...prev,
                              [b.batchId]: { ...c, [item.key]: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        <span className="text-foreground">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button variant="danger" size="sm" onClick={() => setRejectBatch(b)}>
                    <XCircle className="h-4 w-4" /> Reject Shipment
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    disabled={!allChecked || b.status === "Flagged"}
                    onClick={() => void handleAccept(b)}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Accept Custody On-Chain
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <DialogModal
        open={Boolean(rejectBatch)}
        onClose={() => setRejectBatch(null)}
        title={`Reject Incoming Batch #${rejectBatch?.batchId}`}
        description="Rejecting places the batch in Rejected quarantine until Regulator review."
      >
        <form onSubmit={handleReject} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rej-reason">Rejection Reason</Label>
            <Input
              id="rej-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Broken cold-pack seal upon arrival"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectBatch(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Submit Rejection On-Chain
            </Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
