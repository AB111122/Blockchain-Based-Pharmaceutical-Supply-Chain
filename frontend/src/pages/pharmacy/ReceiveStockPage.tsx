import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts, verifyBatchOnChain } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatDate, formatTemp } from "@/lib/utils";
import { Button, Card, DialogModal, Input, Label } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { QRScanner } from "@/components/common/QRScanner";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

export function ReceiveStockPage() {
  const queryClient = useQueryClient();
  const { address, signer } = useWalletStore();
  const { executeTx, addToast } = useTxStore();

  const [verifiedMap, setVerifiedMap] = useState<Record<number, any>>({});
  const [scanId, setScanId] = useState("");
  const [rejectBatch, setRejectBatch] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["batches", "incoming", address],
    queryFn: () => api.getBatches({ pendingTo: address || undefined }),
    enabled: Boolean(address),
  });

  const verifyBeforeAccept = async (batchId: number) => {
    try {
      const check = await verifyBatchOnChain(batchId);
      setVerifiedMap((prev) => ({ ...prev, [batchId]: check }));
      addToast({
        type: check.authentic && !check.isRecalled && !check.isExpired ? "success" : "warning",
        title: `On-Chain Verification — Batch #${batchId}`,
        description: check.authentic
          ? `Authentic (${check.status}). Cold-chain readings: ${check.tempLogs.length}`
          : "Batch failed authenticity check!",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Verification Failed",
        description: err instanceof Error ? err.message : "Unable to verify on-chain",
      });
    }
  };

  const handleQr = (decoded: string) => {
    let raw = decoded;
    try {
      const u = new URL(decoded);
      raw = u.searchParams.get("batchId") || decoded;
    } catch {
      // raw ID
    }
    const id = Number(raw.replace(/[^0-9]/g, ""));
    setScanId(String(id || raw));
    if (id > 0) void verifyBeforeAccept(id);
  };

  const handleAccept = async (batchId: number) => {
    if (!signer) return;
    const res = await executeTx(
      `Accept Pharmacy Stock — Batch #${batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.acceptTransfer(BigInt(batchId));
      },
      { successMessage: `Batch #${batchId} accepted into Pharmacy inventory.` },
    );
    if (res) {
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer || !rejectBatch || !rejectReason.trim()) return;
    const res = await executeTx(
      `Reject Stock — Batch #${rejectBatch.batchId}`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.rejectTransfer(BigInt(rejectBatch.batchId), rejectReason.trim());
      },
      { successMessage: `Batch #${rejectBatch.batchId} rejected and quarantined.` },
    );
    if (res) {
      setRejectBatch(null);
      setRejectReason("");
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
    }
  };

  if (isLoading) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Failed to load incoming pharmacy deliveries." onRetry={() => void refetch()} />;

  const incoming = data?.batches || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Receive & Verify Pharmacy Stock
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Scan the shipment QR label to cryptographically verify provenance and cold-chain compliance
          against the blockchain before accepting custody.
        </p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-base font-bold text-foreground">Scan Incoming Shipment QR</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56 space-y-1.5">
            <Label htmlFor="phm-scan">Batch ID</Label>
            <Input
              id="phm-scan"
              value={scanId}
              onChange={(e) => setScanId(e.target.value)}
              placeholder="Scan QR or enter Batch ID"
            />
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              const id = Number(scanId);
              if (id > 0) void verifyBeforeAccept(id);
            }}
          >
            <ShieldCheck className="h-4 w-4" /> Verify On-Chain
          </Button>
        </div>
        <QRScanner onScan={handleQr} />
      </Card>

      {incoming.length === 0 ? (
        <EmptyState
          title="No Incoming Deliveries"
          description="Wholesaler deliveries addressed to your pharmacy will appear here for QR verification and acceptance."
          icon={ClipboardCheck}
        />
      ) : (
        <div className="space-y-4">
          {incoming.map((b: any) => {
            const check = verifiedMap[b.batchId];
            const verifiedSafe =
              check && check.exists && check.authentic && !check.isRecalled && !check.isExpired && check.status !== "Flagged";
            return (
              <Card key={b.batchId} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-primary">Batch #{b.batchId}</span>
                      <span className="font-bold text-foreground">{b.drug?.name}</span>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      From: {b.ownerInfo?.name} • {b.remainingQuantity} units • Exp:{" "}
                      {formatDate(b.expiryDate)} • Safe: {formatTemp(b.minTemp)}–
                      {formatTemp(b.maxTemp)}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void verifyBeforeAccept(b.batchId)}>
                    <ShieldCheck className="h-4 w-4" /> Run Chain Verification
                  </Button>
                </div>

                {check && (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      verifiedSafe
                        ? "border-success/35 bg-success/10 text-emerald-900 dark:text-emerald-200"
                        : "border-danger/35 bg-danger/10 text-red-900 dark:text-red-200"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {verifiedSafe ? (
                        <CheckCircle2 className="h-4 w-4 text-success" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-danger" />
                      )}
                      {verifiedSafe
                        ? `Verified Authentic on Ethereum — ${check.tempLogs.length} cold-chain checkpoints, zero recall/expiry issues.`
                        : `Verification Alert: Status=${check.status}, Expired=${check.isExpired}, Recalled=${check.isRecalled}.`}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="danger" onClick={() => setRejectBatch(b)}>
                    <XCircle className="h-4 w-4" /> Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    disabled={!verifiedSafe}
                    onClick={() => void handleAccept(b.batchId)}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Accept Into Pharmacy Stock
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
        title={`Reject Delivery — Batch #${rejectBatch?.batchId}`}
      >
        <form onSubmit={handleReject} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="phm-rej">Reason</Label>
            <Input
              id="phm-rej"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Packaging compromised"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectBatch(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Reject Delivery
            </Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
