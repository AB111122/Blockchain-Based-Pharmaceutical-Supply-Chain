import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  MapPin,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
} from "lucide-react";
import { api, ipfsDocumentUrl } from "@/lib/api";
import { getReadContracts, verifyBatchOnChain } from "@/lib/blockchain";
import { buildUnitMerkleTree } from "@shared/merkle";
import { daysUntil, formatDate, formatTemp } from "@/lib/utils";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { Button, Card, Input, Label } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { BatchTimeline } from "@/components/common/BatchTimeline";
import { TempChart } from "@/components/common/TempChart";
import { RouteMap } from "@/components/common/RouteMap";
import { QRScanner } from "@/components/common/QRScanner";
import { EmptyState, LoadingState, ErrorState } from "@/components/common/StateViews";

type Verdict = "AUTHENTIC" | "SUSPICIOUS" | "RECALLED" | "EXPIRED" | "FLAGGED";

export function VerifyMedicinePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [batchInput, setBatchInput] = useState(searchParams.get("batchId") || "1");
  const [serialInput, setSerialInput] = useState(searchParams.get("serial") || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    verdict: Verdict;
    reason: string;
    onChain: Awaited<ReturnType<typeof verifyBatchOnChain>>;
    indexed: any | null;
    unitCheck: { serial: string; valid: boolean; dispensed: boolean } | null;
  } | null>(null);
  const { ipfsGatewayBase } = useRealtimeStore();

  const runVerification = async (rawBatch: string, rawSerial: string) => {
    const cleanInput = rawBatch.trim();
    if (!cleanInput) return;

    setLoading(true);
    setError(null);

    try {
      const numericId = Number(cleanInput.replace(/[^0-9]/g, ""));
      if (!Number.isInteger(numericId) || numericId <= 0) {
        const verdict: Verdict = "SUSPICIOUS";
        const reason = "Invalid batch identifier format — not registered on PharmaChain.";
        await api.logScan({ batchIdInput: cleanInput, verdict, reason }).catch(() => {});
        setResult({
          verdict,
          reason,
          onChain: {
            exists: false,
            authentic: false,
            owner: "",
            status: "Unknown",
            isExpired: false,
            isRecalled: false,
            expiryDate: 0,
            historyLength: 0,
            batch: null,
            drug: null,
            manufacturer: null,
            ownerInfo: null,
            history: [],
            tempLogs: [],
          },
          indexed: null,
          unitCheck: null,
        });
        return;
      }

      // Direct read-only JSON-RPC call (no wallet needed!)
      const onChain = await verifyBatchOnChain(numericId);

      // Fetch enriched indexer timeline/txHashes/serials if available
      let indexed: any = null;
      try {
        const detail = await api.getBatchDetail(numericId);
        indexed = detail.batch;
      } catch {
        // Pure chain verification still works even if batch doesn't exist
      }

      // Optional unit Merkle proof check directly on-chain
      let unitCheck: { serial: string; valid: boolean; dispensed: boolean } | null = null;
      const serialClean = rawSerial.trim();
      if (serialClean && onChain.exists) {
        const knownSerials: string[] = indexed?.unitSerials || [];
        let proof: string[] = [];
        if (knownSerials.includes(serialClean)) {
          const tree = buildUnitMerkleTree(numericId, knownSerials);
          proof = tree.getProof(serialClean);
        }
        const { batchManager } = await getReadContracts();
        const [valid, dispensed] = await batchManager.verifyUnit(
          BigInt(numericId),
          serialClean,
          proof,
        );
        unitCheck = { serial: serialClean, valid, dispensed };
      }

      let verdict: Verdict = "AUTHENTIC";
      let reason = "Cryptographically verified on Ethereum as an authentic pharmaceutical batch.";

      if (!onChain.exists || !onChain.authentic) {
        verdict = "SUSPICIOUS";
        reason = !onChain.exists
          ? "Batch ID does not exist on the PharmaChain blockchain — high counterfeit risk."
          : "Minting manufacturer is not currently approved by the national regulator.";
      } else if (onChain.isRecalled) {
        verdict = "RECALLED";
        reason =
          onChain.batch?.recallReason ||
          "This batch has been officially recalled. Do NOT consume or dispense.";
      } else if (onChain.isExpired) {
        verdict = "EXPIRED";
        reason = "This batch has passed its on-chain expiration date.";
      } else if (onChain.status === "Flagged" || onChain.status === "Rejected") {
        verdict = "FLAGGED";
        reason =
          indexed?.flagReason ||
          "Cold-chain excursion or quality quarantine flag is active on this batch.";
      } else if (unitCheck && !unitCheck.valid) {
        verdict = "SUSPICIOUS";
        reason = `Unit serial "${unitCheck.serial}" failed Merkle proof verification for Batch #${numericId}.`;
      }

      // Log verification scan in backend (triggers Regulator suspicious scan alert if non-authentic)
      await api
        .logScan({
          batchIdInput: cleanInput,
          batchId: onChain.exists ? numericId : null,
          unitSerial: serialClean || null,
          verdict,
          reason,
        })
        .catch(() => {});

      setResult({ verdict, reason, onChain, indexed, unitCheck });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reach read-only blockchain RPC node for verification.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initialBatch = searchParams.get("batchId");
    const initialSerial = searchParams.get("serial") || "";
    if (initialBatch) {
      setBatchInput(initialBatch);
      setSerialInput(initialSerial);
      void runVerification(initialBatch, initialSerial);
    }
  }, []);

  const handleQrDecoded = (decoded: string) => {
    try {
      const url = new URL(decoded);
      const b = url.searchParams.get("batchId") || decoded;
      const s = url.searchParams.get("serial") || "";
      setBatchInput(b);
      setSerialInput(s);
      setSearchParams(s ? { batchId: b, serial: s } : { batchId: b });
      void runVerification(b, s);
    } catch {
      setBatchInput(decoded);
      void runVerification(decoded, serialInput);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(
      serialInput.trim()
        ? { batchId: batchInput.trim(), serial: serialInput.trim() }
        : { batchId: batchInput.trim() },
    );
    void runVerification(batchInput, serialInput);
  };

  const daysLeft = result?.onChain.expiryDate ? daysUntil(result.onChain.expiryDate) : null;

  const timelineEvents =
    result?.indexed?.events && result.indexed.events.length > 0
      ? result.indexed.events
      : (result?.onChain.history || []).map((h, i) => ({
          id: i,
          eventName: h.status,
          status: h.status,
          actor: h.actor,
          timestamp: h.timestamp,
        }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Verify Medicine Authenticity
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Public read-only blockchain verification — no wallet or login required. Scan a QR label or
          enter a Batch ID below.
        </p>
      </div>

      {/* Scanner & Manual Search Card */}
      <Card className="space-y-5">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="space-y-1.5 md:col-span-5">
            <Label htmlFor="verify-batch-id">Batch ID</Label>
            <Input
              id="verify-batch-id"
              value={batchInput}
              onChange={(e) => setBatchInput(e.target.value)}
              placeholder="e.g. 1, 2, 3, or 999999 (counterfeit)"
              required
            />
          </div>
          <div className="space-y-1.5 md:col-span-5">
            <Label htmlFor="verify-unit-serial">Unit Serial Number (Optional)</Label>
            <Input
              id="verify-unit-serial"
              value={serialInput}
              onChange={(e) => setSerialInput(e.target.value)}
              placeholder="e.g. PHC-B0001-U00001"
            />
          </div>
          <div className="flex items-end md:col-span-2">
            <Button type="submit" className="w-full" disabled={loading}>
              <Search className="h-4 w-4" />
              Verify
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <QRScanner onScan={handleQrDecoded} />
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Quick test:</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setBatchInput("1");
                setSerialInput("PHC-B0001-U00001");
                void runVerification("1", "PHC-B0001-U00001");
              }}
            >
              <QrCode className="h-3.5 w-3.5" /> Batch #1 (Insulin)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setBatchInput("999999");
                setSerialInput("");
                void runVerification("999999", "");
              }}
            >
              <ShieldAlert className="h-3.5 w-3.5 text-danger" /> Counterfeit #999999
            </Button>
          </div>
        </div>
      </Card>

      {loading && <LoadingState rows={3} />}
      {error && <ErrorState message={error} onRetry={() => void runVerification(batchInput, serialInput)} />}
      {!result && !loading && !error && (
        <EmptyState
          title="Ready to Verify Any Medicine Batch"
          description="Scan a package QR label or enter a Batch ID (and optional Unit Serial) above to verify authenticity directly against the Ethereum blockchain."
          icon={QrCode}
        />
      )}

      {result && !loading && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Prominent Verdict Banner */}
          <div
            role="status"
            className={`rounded-2xl border-2 p-6 shadow-md ${
              result.verdict === "AUTHENTIC"
                ? "border-emerald-500/40 bg-emerald-500/10"
                : result.verdict === "EXPIRED" || result.verdict === "FLAGGED"
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-red-500/45 bg-red-500/10"
            }`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${
                    result.verdict === "AUTHENTIC"
                      ? "bg-emerald-500 text-white"
                      : result.verdict === "EXPIRED" || result.verdict === "FLAGGED"
                        ? "bg-amber-500 text-slate-950"
                        : "bg-red-600 text-white"
                  }`}
                >
                  {result.verdict === "AUTHENTIC" ? (
                    <ShieldCheck className="h-8 w-8" />
                  ) : result.verdict === "RECALLED" ? (
                    <AlertOctagon className="h-8 w-8" />
                  ) : result.verdict === "SUSPICIOUS" ? (
                    <ShieldAlert className="h-8 w-8" />
                  ) : (
                    <AlertTriangle className="h-8 w-8" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                      {result.verdict === "AUTHENTIC"
                        ? "AUTHENTIC MEDICINE"
                        : result.verdict === "RECALLED"
                          ? "RECALLED — DO NOT USE"
                          : result.verdict === "EXPIRED"
                            ? "EXPIRED BATCH"
                            : result.verdict === "FLAGGED"
                              ? "COLD-CHAIN / QUALITY ALERT"
                              : "SUSPICIOUS / UNVERIFIED"}
                    </h2>
                    {result.onChain.exists && <StatusBadge status={result.onChain.status} />}
                  </div>
                  <p className="mt-1 text-sm text-foreground/90">{result.reason}</p>
                </div>
              </div>

              {daysLeft !== null && result.onChain.exists && (
                <div className="rounded-xl border border-border/70 bg-card/85 px-4 py-3 text-right shrink-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Expiry Countdown
                  </p>
                  <p
                    className={`text-xl font-extrabold ${
                      daysLeft <= 0
                        ? "text-danger"
                        : daysLeft <= 30
                          ? "text-warning"
                          : "text-success"
                    }`}
                  >
                    {daysLeft <= 0 ? `Expired ${Math.abs(daysLeft)}d ago` : `${daysLeft} days left`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Exp: {formatDate(result.onChain.expiryDate)}
                  </p>
                </div>
              )}
            </div>

            {/* Unit Serial Merkle Proof Result */}
            {result.unitCheck && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/90 px-4 py-3 text-sm">
                <div className="flex items-center gap-2">
                  {result.unitCheck.valid ? (
                    <CheckCircle2 className="h-4 w-4 text-success" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-danger" />
                  )}
                  <span>
                    Unit Serial <strong className="font-mono">{result.unitCheck.serial}</strong>:{" "}
                    {result.unitCheck.valid ? "Valid Merkle Leaf" : "Invalid / Counterfeit Serial"}
                  </span>
                </div>
                {result.unitCheck.valid && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      result.unitCheck.dispensed
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {result.unitCheck.dispensed
                      ? "Already Dispensed to Patient"
                      : "Sealed / Not Yet Dispensed"}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Full On-Chain Product & Custody Details */}
          {result.onChain.exists && result.onChain.batch && result.onChain.drug && (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <Card className="space-y-3 lg:col-span-2">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-primary">
                    Pharmaceutical Formulation & Batch Record
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Brand / Product Name</p>
                      <p className="text-base font-bold text-foreground">
                        {result.onChain.drug.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Generic: {result.onChain.drug.genericName}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Dosage & Strength</p>
                      <p className="text-sm font-semibold text-foreground">
                        {result.onChain.drug.dosageForm} — {result.onChain.drug.strength}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        ATC: {result.onChain.drug.atcCode} • Approval: {result.onChain.drug.approvalNo}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Approved Storage Range</p>
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Thermometer className="h-4 w-4 text-primary" />
                        {formatTemp(result.onChain.batch.minTemp)} to{" "}
                        {formatTemp(result.onChain.batch.maxTemp)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {result.onChain.drug.storageConditions}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Batch Quantity & Dates</p>
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Calendar className="h-4 w-4 text-primary" />
                        Mfg: {formatDate(result.onChain.batch.mfgDate)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Remaining: {result.onChain.batch.remainingQuantity} /{" "}
                        {result.onChain.batch.quantity} units
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                    <BlockchainProofChip
                      hash={result.onChain.batch.unitsMerkleRoot}
                      type="cid"
                      label="Merkle Root"
                    />
                    <a
                      href={ipfsDocumentUrl(result.onChain.batch.certificateCID, ipfsGatewayBase)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/5"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Certificate of Analysis (IPFS)
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </Card>

                <Card className="space-y-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-primary">
                    Verified Manufacturer & Custodian
                  </h3>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Manufacturer</p>
                    <p className="font-semibold text-foreground">
                      {result.onChain.manufacturer?.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      License: {result.onChain.manufacturer?.licenseNo}
                    </p>
                    <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5" />
                      {result.onChain.manufacturer?.location}
                    </p>
                  </div>
                  <div className="border-t border-border/70 pt-3 space-y-1">
                    <p className="text-xs text-muted-foreground">Current On-Chain Holder</p>
                    <p className="font-semibold text-foreground">
                      {result.onChain.ownerInfo?.name || "Verified Holder"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Role: {result.onChain.ownerInfo?.role} •{" "}
                      {result.onChain.ownerInfo?.location}
                    </p>
                    <BlockchainProofChip hash={result.onChain.owner} type="address" label="Owner" />
                  </div>
                </Card>
              </div>

              {/* Charts & Map */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-foreground">Cold-Chain Temperature Log</h3>
                    <span className="text-xs text-muted-foreground">
                      Safe: {formatTemp(result.onChain.batch.minTemp)} –{" "}
                      {formatTemp(result.onChain.batch.maxTemp)}
                    </span>
                  </div>
                  <TempChart
                    logs={result.onChain.tempLogs}
                    minTempScaled={result.onChain.batch.minTemp}
                    maxTempScaled={result.onChain.batch.maxTemp}
                  />
                </Card>

                <Card className="space-y-3">
                  <h3 className="text-base font-bold text-foreground">Supply-Chain Route Map</h3>
                  <RouteMap points={result.onChain.tempLogs} />
                </Card>
              </div>

              {/* Provenance Timeline */}
              <Card className="space-y-4">
                <h3 className="text-base font-bold text-foreground">
                  Immutable Custody & Verification Timeline
                </h3>
                <BatchTimeline events={timelineEvents} />
              </Card>
            </>
          )}
        </motion.div>
      )}
    </div>
  );
}
