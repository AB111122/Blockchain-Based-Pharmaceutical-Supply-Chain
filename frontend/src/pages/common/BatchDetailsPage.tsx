import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  QrCode,
  Thermometer,
} from "lucide-react";
import { api, ipfsDocumentUrl } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { daysUntil, formatDate, formatTemp } from "@/lib/utils";
import { Button, Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { BatchTimeline } from "@/components/common/BatchTimeline";
import { TempChart } from "@/components/common/TempChart";
import { RouteMap } from "@/components/common/RouteMap";
import { QRLabelModal } from "@/components/common/QRLabelModal";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function BatchDetailsPage() {
  const { batchId } = useParams();
  const queryClient = useQueryClient();
  const { address, profile, signer } = useWalletStore();
  const { executeTx } = useTxStore();
  const { ipfsGatewayBase } = useRealtimeStore();
  const [qrOpen, setQrOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batch-detail", batchId],
    queryFn: () => api.getBatchDetail(batchId!),
    enabled: Boolean(batchId),
  });

  if (isLoading) return <LoadingState rows={4} />;
  if (isError || !data?.batch) {
    return (
      <ErrorState
        title="Batch Not Found"
        message={`Batch #${batchId} could not be loaded from the PharmaChain indexer.`}
        onRetry={() => void refetch()}
      />
    );
  }

  const batch = data.batch;
  const isOwner = Boolean(address && batch.currentOwner.toLowerCase() === address.toLowerCase());
  const isPendingReceiver = Boolean(
    address && batch.pendingTo && batch.pendingTo.toLowerCase() === address.toLowerCase(),
  );
  const canRecall =
    Boolean(signer) &&
    batch.status !== "Recalled" &&
    (profile?.isAdmin ||
      (address && batch.manufacturer.toLowerCase() === address.toLowerCase()));
  const days = daysUntil(batch.expiryDate);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["batch-detail", batchId] });
    await queryClient.invalidateQueries({ queryKey: ["batches"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const quickAction = async (
    title: string,
    fn: (bm: Awaited<ReturnType<typeof getWriteContracts>>["batchManager"]) => Promise<any>,
    successMessage: string,
  ) => {
    if (!signer) return;
    const res = await executeTx(
      title,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return fn(batchManager);
      },
      { successMessage },
    );
    if (res) await refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to={-1 as any}>
            <Button size="sm" variant="outline">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                Batch #{batch.batchId} — {batch.drug?.name}
              </h1>
              <StatusBadge status={batch.status} />
            </div>
            <p className="text-xs text-muted-foreground">
              {batch.drug?.genericName} • {batch.drug?.dosageForm} • Approval:{" "}
              {batch.drug?.approvalNo}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setQrOpen(true)}>
            <QrCode className="h-4 w-4" /> QR Labels & PDF
          </Button>
          <Link to={`/verify?batchId=${batch.batchId}`}>
            <Button size="sm" variant="secondary">
              Public Verify View
            </Button>
          </Link>

          {/* Role-appropriate quick on-chain actions */}
          {isOwner && batch.status === "Manufactured" && (
            <Button
              size="sm"
              variant="success"
              onClick={() =>
                void quickAction(
                  `Approve Quality — Batch #${batch.batchId}`,
                  (bm) => bm.approveQuality(BigInt(batch.batchId), ""),
                  `Batch #${batch.batchId} approved for dispatch.`,
                )
              }
            >
              <CheckCircle2 className="h-4 w-4" /> Approve QA
            </Button>
          )}
          {isPendingReceiver && batch.status === "InTransit" && (
            <Button
              size="sm"
              variant="success"
              onClick={() =>
                void quickAction(
                  `Accept Custody — Batch #${batch.batchId}`,
                  (bm) => bm.acceptTransfer(BigInt(batch.batchId)),
                  `Custody of Batch #${batch.batchId} accepted.`,
                )
              }
            >
              <CheckCircle2 className="h-4 w-4" /> Accept Custody
            </Button>
          )}
          {batch.status === "Recalled" && signer && profile?.isApproved && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void quickAction(
                  `Acknowledge Recall — Batch #${batch.batchId}`,
                  (bm) => bm.acknowledgeRecall(BigInt(batch.batchId)),
                  "Recall acknowledged on-chain.",
                )
              }
            >
              Acknowledge Recall
            </Button>
          )}
          {canRecall && (
            <Button
              size="sm"
              variant="danger"
              onClick={() =>
                void quickAction(
                  `Emergency Recall — Batch #${batch.batchId}`,
                  (bm) => bm.recallBatch(BigInt(batch.batchId), "Regulatory emergency safety recall"),
                  `Batch #${batch.batchId} permanently recalled.`,
                )
              }
            >
              <AlertOctagon className="h-4 w-4" /> Recall Batch
            </Button>
          )}
        </div>
      </div>

      {/* Metadata & Proofs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
            On-Chain Batch Specifications
          </h2>
          <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Quantity Remaining</p>
              <p className="font-mono text-base font-bold text-foreground">
                {batch.remainingQuantity} / {batch.quantity}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Manufactured Date</p>
              <p className="font-semibold text-foreground">{formatDate(batch.mfgDate)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Expiry Date</p>
              <p className={`font-semibold ${days <= 30 ? "text-warning" : "text-foreground"}`}>
                {formatDate(batch.expiryDate)} ({days > 0 ? `${days}d` : "Expired"})
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Safe Cold-Chain</p>
              <p className="inline-flex items-center gap-1 font-semibold text-foreground">
                <Thermometer className="h-4 w-4 text-primary" />
                {formatTemp(batch.minTemp)} – {formatTemp(batch.maxTemp)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Manufacturer</p>
              <p className="font-semibold text-foreground">{batch.manufacturerInfo?.name}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Current Owner</p>
              <p className="font-semibold text-foreground">
                {batch.ownerInfo?.name} ({batch.ownerInfo?.role})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
            <BlockchainProofChip hash={batch.txHash} type="tx" label="Mint Tx" />
            <BlockchainProofChip hash={batch.unitsMerkleRoot} type="cid" label="Merkle Root" />
            <a
              href={ipfsDocumentUrl(batch.certificateCID, ipfsGatewayBase)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/5"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              View Quality Certificate (IPFS)
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
            Unit Serialization Summary
          </h2>
          <p className="text-xs text-muted-foreground">
            Each individual unit serial is committed inside the on-chain Merkle root to prevent
            duplication and double-dispensing.
          </p>
          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {(batch.unitStates || []).slice(0, 20).map((u: any) => (
              <div
                key={u.serial}
                className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-xs"
              >
                <span className="font-mono">{u.serial}</span>
                <span
                  className={
                    u.dispensed
                      ? "font-semibold text-muted-foreground"
                      : "font-semibold text-success"
                  }
                >
                  {u.dispensed ? "Dispensed" : "Sealed"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Telemetry Chart & Route Map */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-foreground">Cold-Chain Temperature Telemetry</h2>
          <TempChart
            logs={batch.tempLogs || []}
            minTempScaled={batch.minTemp}
            maxTempScaled={batch.maxTemp}
          />
        </Card>
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-foreground">Geographic Route Checkpoints</h2>
          <RouteMap points={batch.tempLogs || []} />
        </Card>
      </div>

      {/* Provenance Timeline */}
      <Card className="space-y-4">
        <h2 className="text-base font-bold text-foreground">Immutable Lifecycle History</h2>
        <BatchTimeline events={batch.events || []} />
      </Card>

      <QRLabelModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        batchId={batch.batchId}
        drugName={batch.drug?.name || `Batch #${batch.batchId}`}
        manufacturerName={batch.manufacturerInfo?.name || "Approved Manufacturer"}
        expiryDate={batch.expiryDate}
        merkleRoot={batch.unitsMerkleRoot}
        serials={batch.unitSerials || []}
      />
    </div>
  );
}
