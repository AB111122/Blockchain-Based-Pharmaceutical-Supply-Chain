import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, ExternalLink, Eye, X } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatDate, formatTemp } from "@/lib/utils";
import { Button, DialogModal, Input, Label, Select } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function BatchMonitorPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { signer, profile } = useWalletStore();
  const { executeTx } = useTxStore();

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [drawerBatch, setDrawerBatch] = useState<any | null>(null);
  const [recallTarget, setRecallTarget] = useState<any | null>(null);
  const [recallReason, setRecallReason] = useState("");
  const [resolveTarget, setResolveTarget] = useState<{ batch: any; type: "Flagged" | "Rejected" } | null>(
    null,
  );
  const [resolveReason, setResolveReason] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", statusFilter],
    queryFn: () => api.getBatches({ status: statusFilter }),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["batches"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
    await queryClient.invalidateQueries({ queryKey: ["alerts"] });
  };

  const handleRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer || !recallTarget || !recallReason.trim()) return;
    const res = await executeTx(
      `Recall Batch #${recallTarget.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.recallBatch(BigInt(recallTarget.batchId), recallReason.trim());
      },
      { successMessage: `Batch #${recallTarget.batchId} permanently recalled on-chain.` },
    );
    if (res) {
      setRecallTarget(null);
      setRecallReason("");
      await refresh();
    }
  };

  const handleResolveSideState = async (resume: boolean) => {
    if (!signer || !resolveTarget || !resolveReason.trim()) return;
    const { batch, type } = resolveTarget;
    const res = await executeTx(
      `${resume ? "Resume" : "Recall"} ${type} Batch #${batch.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return type === "Flagged"
          ? batchManager.resolveFlag(BigInt(batch.batchId), resume, resolveReason.trim())
          : batchManager.resolveRejected(BigInt(batch.batchId), resume, resolveReason.trim());
      },
      {
        successMessage: resume
          ? `Batch #${batch.batchId} cleared and resumed.`
          : `Batch #${batch.batchId} escalated to Recalled.`,
      },
    );
    if (res) {
      setResolveTarget(null);
      setResolveReason("");
      await refresh();
    }
  };

  if (isLoading) return <LoadingState rows={5} />;
  if (isError) return <ErrorState message="Could not load batches." onRetry={() => void refetch()} />;

  const isAdmin = Boolean(profile?.isAdmin);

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
          <p className="text-xs text-muted-foreground">{b.drug?.genericName}</p>
        </div>
      ),
    },
    {
      key: "owner",
      header: "Current Holder",
      render: (b) => (
        <div>
          <p className="text-sm font-medium text-foreground">{b.ownerInfo?.name || "—"}</p>
          <p className="text-xs text-muted-foreground">{b.ownerInfo?.role}</p>
        </div>
      ),
    },
    {
      key: "quantity",
      header: "Units Left",
      sortable: true,
      sortValue: (b) => b.remainingQuantity,
      render: (b) => (
        <span className="font-mono text-xs font-semibold">
          {b.remainingQuantity} / {b.quantity}
        </span>
      ),
    },
    {
      key: "temp",
      header: "Safe Temp",
      render: (b) => (
        <span className="text-xs text-muted-foreground">
          {formatTemp(b.minTemp)} – {formatTemp(b.maxTemp)}
        </span>
      ),
    },
    {
      key: "expiryDate",
      header: "Expiry",
      sortable: true,
      render: (b) => <span className="text-xs">{formatDate(b.expiryDate)}</span>,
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
        <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setDrawerBatch(b)}>
            <Eye className="h-3.5 w-3.5" /> Inspect
          </Button>
          {isAdmin && (b.status === "Flagged" || b.status === "Rejected") && (
            <Button
              size="sm"
              variant="warning"
              onClick={() => setResolveTarget({ batch: b, type: b.status })}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
            </Button>
          )}
          {isAdmin && b.status !== "Recalled" && (
            <Button size="sm" variant="danger" onClick={() => setRecallTarget(b)}>
              <AlertOctagon className="h-3.5 w-3.5" /> Recall
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Global Batch Monitor
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect all ERC-721 medicine batches across the supply chain, resolve cold-chain flags, or
          issue instant on-chain recalls.
        </p>
      </div>

      <DataTable
        data={data?.batches || []}
        columns={columns}
        onRowClick={(b) => setDrawerBatch(b)}
        searchPlaceholder="Search batch ID, medicine name, holder…"
        searchFields={(b) => `${b.batchId} ${b.drug?.name} ${b.ownerInfo?.name} ${b.status}`}
        filterElement={
          <Select
            aria-label="Filter batches by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
          >
            <option value="ALL">All Statuses</option>
            <option value="Manufactured">Manufactured</option>
            <option value="QualityApproved">Quality Approved</option>
            <option value="InTransit">In Transit</option>
            <option value="ReceivedByDistributor">At Distributor</option>
            <option value="ReceivedByWholesaler">At Wholesaler</option>
            <option value="ReceivedByPharmacy">At Pharmacy</option>
            <option value="PartiallyDispensed">Partially Dispensed</option>
            <option value="Dispensed">Dispensed</option>
            <option value="Flagged">Flagged</option>
            <option value="Rejected">Rejected</option>
            <option value="Recalled">Recalled</option>
            <option value="Expired">Expired</option>
          </Select>
        }
      />

      {/* Batch Details Slide-Over Drawer */}
      {drawerBatch && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Batch #${drawerBatch.batchId} quick details`}
          onClick={() => setDrawerBatch(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col justify-between border-l border-border bg-card p-6 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-extrabold text-primary">
                      Batch #{drawerBatch.batchId}
                    </span>
                    <StatusBadge status={drawerBatch.status} />
                  </div>
                  <p className="mt-1 text-base font-bold text-foreground">
                    {drawerBatch.drug?.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {drawerBatch.drug?.genericName} • {drawerBatch.drug?.approvalNo}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerBatch(null)}
                  aria-label="Close details drawer"
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/30 p-4 text-xs">
                <div>
                  <p className="text-muted-foreground">Current Holder</p>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {drawerBatch.ownerInfo?.name || "—"}
                  </p>
                  <p className="text-muted-foreground">{drawerBatch.ownerInfo?.role}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Remaining Units</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {drawerBatch.remainingQuantity} / {drawerBatch.quantity}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Safe Temperature</p>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {formatTemp(drawerBatch.minTemp)} – {formatTemp(drawerBatch.maxTemp)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Expiry Date</p>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {formatDate(drawerBatch.expiryDate)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Cryptographic Proofs
                </p>
                <div className="flex flex-wrap gap-2">
                  <BlockchainProofChip hash={drawerBatch.txHash} type="tx" label="Mint Tx" />
                  <BlockchainProofChip
                    hash={drawerBatch.unitsMerkleRoot}
                    type="cid"
                    label="Merkle Root"
                  />
                </div>
              </div>

              {drawerBatch.recallReason && (
                <div className="rounded-xl border border-danger/35 bg-danger/10 p-3 text-xs text-danger">
                  <strong>Recall Reason:</strong> {drawerBatch.recallReason}
                </div>
              )}
              {drawerBatch.flagReason && (
                <div className="rounded-xl border border-warning/35 bg-warning/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <strong>Flag Reason:</strong> {drawerBatch.flagReason}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const id = drawerBatch.batchId;
                  setDrawerBatch(null);
                  navigate(`/batches/${id}`);
                }}
              >
                <ExternalLink className="h-4 w-4" /> Full Batch Page
              </Button>
              {isAdmin && drawerBatch.status !== "Recalled" && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const target = drawerBatch;
                    setDrawerBatch(null);
                    setRecallTarget(target);
                  }}
                >
                  <AlertOctagon className="h-4 w-4" /> Recall Batch
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recall Modal */}
      <DialogModal
        open={Boolean(recallTarget)}
        onClose={() => setRecallTarget(null)}
        title={`Issue On-Chain Recall — Batch #${recallTarget?.batchId}`}
        description="Recalling permanently blocks transfers and patient dispensing and notifies all holders."
      >
        <form onSubmit={handleRecall} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="recall-reason">Recall Reason</Label>
            <Input
              id="recall-reason"
              value={recallReason}
              onChange={(e) => setRecallReason(e.target.value)}
              placeholder="e.g. Class I Recall — Potency degradation after thermal excursion"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRecallTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Execute Recall Transaction
            </Button>
          </div>
        </form>
      </DialogModal>

      {/* Resolve Flag / Rejected Modal */}
      <DialogModal
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title={`Resolve ${resolveTarget?.type} Batch #${resolveTarget?.batch.batchId}`}
        description="Choose whether to clear QA and resume the previous supply-chain stage, or escalate to a permanent Recall."
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="resolve-reason">Inspector Assessment Note</Label>
            <Input
              id="resolve-reason"
              value={resolveReason}
              onChange={(e) => setResolveReason(e.target.value)}
              placeholder="e.g. Stability lab assay passed — cleared to resume transit"
              required
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="danger"
              disabled={!resolveReason.trim()}
              onClick={() => void handleResolveSideState(false)}
            >
              Escalate to Recalled
            </Button>
            <Button
              variant="success"
              disabled={!resolveReason.trim()}
              onClick={() => void handleResolveSideState(true)}
            >
              Clear & Resume Flow
            </Button>
          </div>
        </div>
      </DialogModal>
    </div>
  );
}
