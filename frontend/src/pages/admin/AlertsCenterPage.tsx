import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, Clock, ShieldAlert, Thermometer } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatDate, formatDateTime, formatTemp } from "@/lib/utils";
import { Button, Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

type AlertTab = "breaches" | "expired" | "scans" | "recalls";

export function AlertsCenterPage() {
  const [tab, setTab] = useState<AlertTab>("breaches");
  const queryClient = useQueryClient();
  const { signer } = useWalletStore();
  const { executeTx } = useTxStore();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["alerts"],
    queryFn: api.getAlerts,
  });

  const handleMarkExpired = async (batchId: number) => {
    if (!signer) return;
    const res = await executeTx(
      `Mark Batch #${batchId} Expired`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.markExpired(BigInt(batchId));
      },
      { successMessage: `Batch #${batchId} locked as Expired on-chain.` },
    );
    if (res) {
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
    }
  };

  if (isLoading) return <LoadingState rows={4} />;
  if (isError || !data) return <ErrorState message="Failed to load compliance alerts." onRetry={() => void refetch()} />;

  const tabs: { key: AlertTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: "breaches", label: "Temperature Breaches", count: data.tempBreaches.length, icon: Thermometer },
    { key: "expired", label: "Expired / Near-Expiry", count: data.expiredStock.length, icon: Clock },
    { key: "scans", label: "Suspicious Scans", count: data.suspiciousScans.length, icon: ShieldAlert },
    { key: "recalls", label: "Recalls & Acks", count: data.recalls.length, icon: AlertOctagon },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Compliance & Safety Alerts Center
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor cold-chain excursions, near-expiry stock, counterfeit scan attempts, and recall
          acknowledgement progress in real time.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "breaches" &&
        (data.tempBreaches.length === 0 ? (
          <EmptyState
            title="Zero Cold-Chain Breaches"
            description="All temperature checkpoints are currently within approved storage specifications."
            icon={Thermometer}
          />
        ) : (
          <div className="space-y-3">
            {data.tempBreaches.map((t: any) => (
              <Card key={t.id} className="flex flex-col gap-3 border-danger/30 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/batches/${t.batchId}`} className="font-mono font-bold text-primary hover:underline">
                      Batch #{t.batchId}
                    </Link>
                    <span className="font-semibold text-foreground">{t.batch?.drug?.name}</span>
                    <StatusBadge status={t.batch?.status || "Flagged"} />
                  </div>
                  <p className="text-sm text-danger font-semibold">
                    Recorded {formatTemp(t.tempScaled)} at {t.locationLabel} (Allowed:{" "}
                    {formatTemp(t.batch?.minTemp ?? 0)} – {formatTemp(t.batch?.maxTemp ?? 0)})
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(t.timestamp)}</p>
                </div>
                <BlockchainProofChip hash={t.txHash} type="tx" />
              </Card>
            ))}
          </div>
        ))}

      {tab === "expired" &&
        (data.expiredStock.length === 0 ? (
          <EmptyState
            title="No Expired or Expiring Stock"
            description="No active batches are expired or expiring within the next 30 days."
            icon={Clock}
          />
        ) : (
          <div className="space-y-3">
            {data.expiredStock.map((b: any) => (
              <Card key={b.batchId} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Link to={`/batches/${b.batchId}`} className="font-mono font-bold text-primary hover:underline">
                      Batch #{b.batchId}
                    </Link>
                    <span className="font-semibold text-foreground">{b.drug?.name}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Expiry: <strong>{formatDate(b.expiryDate)}</strong> • Holder:{" "}
                    {b.ownerInfo?.name || b.currentOwner}
                  </p>
                </div>
                {b.isExpired && b.status !== "Expired" && signer && (
                  <Button size="sm" variant="warning" onClick={() => void handleMarkExpired(b.batchId)}>
                    Lock Expired On-Chain
                  </Button>
                )}
              </Card>
            ))}
          </div>
        ))}

      {tab === "scans" &&
        (data.suspiciousScans.length === 0 ? (
          <EmptyState
            title="No Suspicious Verification Scans"
            description="No counterfeit, recalled, or invalid QR verification scans have been detected."
            icon={ShieldAlert}
          />
        ) : (
          <div className="space-y-3">
            {data.suspiciousScans.map((s: any) => (
              <Card key={s.id} className="flex flex-col gap-2 border-danger/30 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={s.verdict} />
                    <span className="font-mono text-sm font-bold text-foreground">
                      Input: {s.batchIdInput}
                    </span>
                    {s.unitSerial && (
                      <span className="font-mono text-xs text-muted-foreground">
                        Serial: {s.unitSerial}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{s.reason}</p>
                </div>
                <span className="text-xs text-muted-foreground shrink-0">
                  {formatDateTime(s.scannedAt)}
                </span>
              </Card>
            ))}
          </div>
        ))}

      {tab === "recalls" &&
        (data.recalls.length === 0 ? (
          <EmptyState
            title="No Active Recalls"
            description="All circulating medicine batches are currently free of regulatory recalls."
            icon={AlertOctagon}
          />
        ) : (
          <div className="space-y-3">
            {data.recalls.map((b: any) => (
              <Card key={b.batchId} className="space-y-3 border-danger/35">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link to={`/batches/${b.batchId}`} className="font-mono font-bold text-primary hover:underline">
                      Batch #{b.batchId}
                    </Link>
                    <span className="font-semibold text-foreground">{b.drug?.name}</span>
                    <StatusBadge status="Recalled" />
                  </div>
                  <span className="text-xs font-semibold text-foreground">
                    Acknowledgements: {b.recallAcks?.length || 0}
                  </span>
                </div>
                <p className="text-sm text-danger">{b.recallReason}</p>
                {b.recallAcks?.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {b.recallAcks.map((a: any) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-2.5 py-1 text-xs"
                      >
                        <strong>{a.holderInfo?.name || a.holder.slice(0, 10)}</strong>
                        <BlockchainProofChip hash={a.txHash} type="tx" />
                      </span>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        ))}
    </div>
  );
}
