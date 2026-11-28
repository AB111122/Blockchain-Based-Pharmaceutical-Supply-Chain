import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { Button, Card, Label, Select } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

export function OutgoingTransfersPage() {
  const queryClient = useQueryClient();
  const { address, profile, signer } = useWalletStore();
  const { executeTx } = useTxStore();

  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [selectedReceiver, setSelectedReceiver] = useState("");

  const nextRole =
    profile?.role === "Distributor"
      ? "Wholesaler"
      : profile?.role === "Wholesaler"
        ? "Pharmacy"
        : "Distributor";

  const requiredStatus =
    profile?.role === "Distributor"
      ? "ReceivedByDistributor"
      : profile?.role === "Wholesaler"
        ? "ReceivedByWholesaler"
        : "QualityApproved";

  const { data: batchesData, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", "owner", address],
    queryFn: () => api.getBatches({ owner: address || undefined }),
    enabled: Boolean(address),
  });

  const { data: receiversData } = useQuery({
    queryKey: ["participants", nextRole, "Approved"],
    queryFn: () => api.getParticipants({ role: nextRole, status: "Approved" }),
  });

  const owned = batchesData?.batches || [];
  const eligible = owned.filter((b: any) => b.status === requiredStatus);
  const pendingOutgoing = owned.filter((b: any) => b.status === "InTransit");
  const receivers = receiversData?.participants || [];

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["batches"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer) return;
    const batchId = Number(selectedBatchId || eligible[0]?.batchId);
    const to = selectedReceiver || receivers[0]?.wallet;
    if (!batchId || !to) return;

    const res = await executeTx(
      `Dispatch Batch #${batchId} to ${nextRole}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.initiateTransfer(BigInt(batchId), to);
      },
      { successMessage: `Batch #${batchId} initiated InTransit to approved ${nextRole}.` },
    );
    if (res) await refresh();
  };

  const handleCancel = async (batchId: number) => {
    if (!signer) return;
    const res = await executeTx(
      `Cancel Transfer — Batch #${batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.cancelTransfer(BigInt(batchId));
      },
      { successMessage: `Pending transfer for Batch #${batchId} cancelled.` },
    );
    if (res) await refresh();
  };

  if (isLoading) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Failed to load outgoing transfers." onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Outgoing Custody Transfers
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Initiate two-step custody transfers to approved <strong>{nextRole}</strong> organizations
          and track pending acceptance.
        </p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-base font-bold text-foreground">Create Outgoing Transfer</h2>
        {eligible.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No batches in status <strong>{requiredStatus}</strong> are ready to ship right now.
          </p>
        ) : (
          <form onSubmit={handleDispatch} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-batch">Batch Ready to Ship</Label>
              <Select
                id="out-batch"
                value={selectedBatchId || eligible[0]?.batchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
              >
                {eligible.map((b: any) => (
                  <option key={b.batchId} value={b.batchId}>
                    Batch #{b.batchId} — {b.drug?.name} ({b.remainingQuantity} units)
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="out-recv">Approved {nextRole}</Label>
              <Select
                id="out-recv"
                value={selectedReceiver || receivers[0]?.wallet || ""}
                onChange={(e) => setSelectedReceiver(e.target.value)}
              >
                {receivers.map((r: any) => (
                  <option key={r.wallet} value={r.wallet}>
                    {r.name} ({r.licenseNo}) — {r.location}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-end">
              <Button type="submit" disabled={!signer || receivers.length === 0} className="w-full">
                <Send className="h-4 w-4" /> Initiate Transfer
              </Button>
            </div>
          </form>
        )}
      </Card>

      <div className="space-y-3">
        <h2 className="text-base font-bold text-foreground">
          In-Transit Shipments Awaiting Acceptance ({pendingOutgoing.length})
        </h2>
        {pendingOutgoing.length === 0 ? (
          <EmptyState
            title="No Pending Outgoing Transfers"
            description="Once you initiate a transfer, it will appear here until the receiver accepts or rejects."
            icon={Send}
          />
        ) : (
          pendingOutgoing.map((b: any) => (
            <Card key={b.batchId} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-primary">Batch #{b.batchId}</span>
                  <span className="font-semibold text-foreground">{b.drug?.name}</span>
                  <StatusBadge status={b.status} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Recipient: <strong>{b.pendingToInfo?.name || b.pendingTo}</strong> (
                  {b.pendingToInfo?.location || "Approved recipient"})
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => void handleCancel(b.batchId)}>
                <XCircle className="h-4 w-4 text-danger" /> Cancel Transfer
              </Button>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
