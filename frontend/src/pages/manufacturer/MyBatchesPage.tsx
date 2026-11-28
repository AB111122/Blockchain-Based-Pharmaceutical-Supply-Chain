import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Eye, PackagePlus, Send, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { daysUntil, formatDate } from "@/lib/utils";
import { Button, DialogModal, Label, Select } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function MyBatchesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { address, signer } = useWalletStore();
  const { executeTx } = useTxStore();

  const [transferBatch, setTransferBatch] = useState<any | null>(null);
  const [selectedDistributor, setSelectedDistributor] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", "manufacturer", address],
    queryFn: () => api.getBatches({ manufacturer: address || undefined }),
  });

  const { data: distributorsData } = useQuery({
    queryKey: ["participants", "Distributor", "Approved"],
    queryFn: () => api.getParticipants({ role: "Distributor", status: "Approved" }),
  });

  const distributors = distributorsData?.participants || [];

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["batches"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const handleApproveQuality = async (batch: any) => {
    if (!signer) return;
    const res = await executeTx(
      `Approve QA — Batch #${batch.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.approveQuality(BigInt(batch.batchId), "");
      },
      { successMessage: `Batch #${batch.batchId} is now QualityApproved and ready to ship.` },
    );
    if (res) await refresh();
  };

  const handleInitiateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer || !transferBatch) return;
    const to = selectedDistributor || distributors[0]?.wallet;
    if (!to) return;

    const res = await executeTx(
      `Transfer Batch #${transferBatch.batchId} to Distributor`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.initiateTransfer(BigInt(transferBatch.batchId), to);
      },
      { successMessage: `Batch #${transferBatch.batchId} placed InTransit to selected Distributor.` },
    );
    if (res) {
      setTransferBatch(null);
      await refresh();
    }
  };

  const handleCancelTransfer = async (batch: any) => {
    if (!signer) return;
    const res = await executeTx(
      `Cancel Pending Transfer — Batch #${batch.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.cancelTransfer(BigInt(batch.batchId));
      },
      { successMessage: `Transfer cancelled; Batch #${batch.batchId} restored to QualityApproved.` },
    );
    if (res) await refresh();
  };

  if (isLoading) return <LoadingState rows={4} />;
  if (isError) return <ErrorState message="Failed to load manufactured batches." onRetry={() => void refetch()} />;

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
          <p className="text-xs text-muted-foreground">{b.drug?.approvalNo}</p>
        </div>
      ),
    },
    {
      key: "remainingQuantity",
      header: "Remaining",
      sortable: true,
      render: (b) => (
        <span className="font-mono text-xs font-semibold">
          {b.remainingQuantity} / {b.quantity}
        </span>
      ),
    },
    {
      key: "expiryDate",
      header: "Expiry",
      sortable: true,
      render: (b) => {
        const days = daysUntil(b.expiryDate);
        return (
          <div className="flex items-center gap-1.5 text-xs">
            <span>{formatDate(b.expiryDate)}</span>
            {days <= 30 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning">
                <AlertTriangle className="h-3 w-3" /> {days <= 0 ? "Expired" : `${days}d`}
              </span>
            )}
          </div>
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
        const isOwner = address && b.currentOwner.toLowerCase() === address.toLowerCase();
        return (
          <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/batches/${b.batchId}`)}>
              <Eye className="h-3.5 w-3.5" /> Details
            </Button>
            {isOwner && b.status === "Manufactured" && (
              <Button size="sm" variant="success" onClick={() => void handleApproveQuality(b)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve QA
              </Button>
            )}
            {isOwner && b.status === "QualityApproved" && (
              <Button
                size="sm"
                onClick={() => {
                  setTransferBatch(b);
                  setSelectedDistributor(distributors[0]?.wallet || "");
                }}
              >
                <Send className="h-3.5 w-3.5" /> Transfer to Distributor
              </Button>
            )}
            {isOwner && b.status === "InTransit" && (
              <Button size="sm" variant="outline" onClick={() => void handleCancelTransfer(b)}>
                <XCircle className="h-3.5 w-3.5 text-danger" /> Cancel
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Manufactured Batches
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Approve quality certificates, dispatch batches to approved distributors, and monitor
            downstream lifecycle status.
          </p>
        </div>
        <Link to="/manufacturer/create-batch">
          <Button>
            <PackagePlus className="h-4 w-4" /> Create New Batch
          </Button>
        </Link>
      </div>

      <DataTable
        data={data?.batches || []}
        columns={columns}
        onRowClick={(b) => navigate(`/batches/${b.batchId}`)}
        searchPlaceholder="Search batch ID or medicine…"
        searchFields={(b) => `${b.batchId} ${b.drug?.name} ${b.status}`}
      />

      <DialogModal
        open={Boolean(transferBatch)}
        onClose={() => setTransferBatch(null)}
        title={`Dispatch Batch #${transferBatch?.batchId} to Distributor`}
        description="Initiates Step 1 of the two-step custody handshake (QualityApproved → InTransit)."
      >
        <form onSubmit={handleInitiateTransfer} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="dist-select">Approved Distributor</Label>
            <Select
              id="dist-select"
              value={selectedDistributor}
              onChange={(e) => setSelectedDistributor(e.target.value)}
              required
            >
              {distributors.map((d: any) => (
                <option key={d.wallet} value={d.wallet}>
                  {d.name} ({d.licenseNo}) — {d.location}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTransferBatch(null)}>
              Cancel
            </Button>
            <Button type="submit">Initiate Transfer On-Chain</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
