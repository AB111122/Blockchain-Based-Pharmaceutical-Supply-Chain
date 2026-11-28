import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, Eye } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatDate } from "@/lib/utils";
import { Button, Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

export function RecallNoticesPage() {
  const queryClient = useQueryClient();
  const { address, signer } = useWalletStore();
  const { executeTx } = useTxStore();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["alerts"],
    queryFn: api.getAlerts,
  });

  const handleAcknowledge = async (batchId: number) => {
    if (!signer) return;
    const res = await executeTx(
      `Acknowledge Recall — Batch #${batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.acknowledgeRecall(BigInt(batchId));
      },
      { successMessage: `Recall acknowledgement for Batch #${batchId} anchored on-chain.` },
    );
    if (res) {
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
    }
  };

  if (isLoading) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Failed to load recall notices." onRetry={() => void refetch()} />;

  const recalls = data?.recalls || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Regulatory Recall Notices
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Quarantine any recalled stock immediately and submit your on-chain recall acknowledgement
          for regulatory audit compliance.
        </p>
      </div>

      {recalls.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-danger/45 bg-danger/10 p-5"
        >
          <AlertOctagon className="mt-0.5 h-6 w-6 text-danger shrink-0" />
          <div>
            <h2 className="text-base font-extrabold text-danger">
              {recalls.length} Active Pharmaceutical Recall Notice{recalls.length > 1 ? "s" : ""}
            </h2>
            <p className="mt-1 text-sm text-foreground">
              Dispensing and custody transfers for recalled batches are automatically blocked at the
              smart-contract level. Physically segregate affected stock and acknowledge below.
            </p>
          </div>
        </div>
      )}

      {recalls.length === 0 ? (
        <EmptyState
          title="No Active Recall Notices"
          description="There are currently no recalled pharmaceutical batches requiring action."
          icon={CheckCircle2}
        />
      ) : (
        <div className="space-y-4">
          {recalls.map((b: any) => {
            const alreadyAcked = Boolean(
              address &&
                b.recallAcks?.some((a: any) => a.holder.toLowerCase() === address.toLowerCase()),
            );
            return (
              <Card key={b.batchId} className="space-y-3 border-danger/35">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold text-primary">
                        Batch #{b.batchId}
                      </span>
                      <span className="font-bold text-foreground">{b.drug?.name}</span>
                      <StatusBadge status="Recalled" />
                    </div>
                    <p className="mt-1 text-sm font-semibold text-danger">{b.recallReason}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Current Holder: {b.ownerInfo?.name || b.currentOwner} • Expiry:{" "}
                      {formatDate(b.expiryDate)} • Acknowledgements: {b.recallAcks?.length || 0}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link to={`/batches/${b.batchId}`}>
                      <Button size="sm" variant="outline">
                        <Eye className="h-4 w-4" /> Details
                      </Button>
                    </Link>
                    {alreadyAcked ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-success/15 px-3 py-2 text-xs font-bold text-success">
                        <CheckCircle2 className="h-4 w-4" /> Acknowledged
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!signer}
                        onClick={() => void handleAcknowledge(b.batchId)}
                      >
                        Acknowledge Recall On-Chain
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
