import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, PackagePlus, QrCode, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { getReadContracts, getWriteContracts } from "@/lib/blockchain";
import { buildUnitMerkleTree, generateUnitSerials } from "@shared/merkle";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { Button, Card, Input, Label, Select } from "@/components/ui/primitives";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { QRLabelModal } from "@/components/common/QRLabelModal";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function CreateBatchPage() {
  const queryClient = useQueryClient();
  const { signer, profile } = useWalletStore();
  const { executeTx, addToast } = useTxStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [drugId, setDrugId] = useState("1");
  const [quantity, setQuantity] = useState(15);
  const [minTempC, setMinTempC] = useState("2.0");
  const [maxTempC, setMaxTempC] = useState("8.0");
  const [expiryDays, setExpiryDays] = useState(365);
  const [serialPrefix, setSerialPrefix] = useState("PHC");

  // Step 2: IPFS certificate upload
  const [uploading, setUploading] = useState(false);
  const [certificateCID, setCertificateCID] = useState("");
  const [certFilename, setCertFilename] = useState("");
  const [certMode, setCertMode] = useState<"pinata" | "dev-local" | "">("");

  // Client-side generated serials & Merkle tree preview
  const [previewBatchId, setPreviewBatchId] = useState<number | null>(null);
  const [generatedSerials, setGeneratedSerials] = useState<string[]>([]);
  const [merkleRoot, setMerkleRoot] = useState("");

  // Post-mint result
  const [mintedResult, setMintedResult] = useState<{
    batchId: number;
    drugName: string;
    expiryDate: number;
    merkleRoot: string;
    serials: string[];
    txHash: string;
  } | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const { data: drugsData, isLoading, isError, refetch } = useQuery({
    queryKey: ["drugs"],
    queryFn: () => api.getDrugs(),
  });

  const drugs = drugsData?.drugs || [];
  const selectedDrug = drugs.find((d: any) => String(d.drugId) === String(drugId)) || drugs[0];

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadIpfsFile(file);
      setCertificateCID(res.cid);
      setCertFilename(res.filename);
      setCertMode(res.mode);
      addToast({
        type: "success",
        title: "Certificate Uploaded",
        description: `CID: ${res.cid.slice(0, 20)}… (${res.mode})`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "IPFS Upload Failed",
        description: err instanceof Error ? err.message : "Upload error",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateSignedCoa = async () => {
    setUploading(true);
    try {
      const coa = {
        document: "GMP Certificate of Analysis",
        manufacturer: profile?.name || "Approved Manufacturer",
        licenseNo: profile?.licenseNo || "MFG-VERIFIED",
        drug: selectedDrug?.name || `Drug #${drugId}`,
        approvalNo: selectedDrug?.approvalNo || "",
        storageRangeC: `${minTempC}°C to ${maxTempC}°C`,
        batchQuantity: quantity,
        assayPurity: "99.7%",
        microbialLimit: "PASS (USP <61>)",
        issuedAt: new Date().toISOString(),
      };
      const res = await api.uploadIpfsJson(coa, `coa-${Date.now()}.json`);
      setCertificateCID(res.cid);
      setCertFilename(res.filename);
      setCertMode(res.mode);
      addToast({
        type: "success",
        title: "GMP CoA Generated & Pinned",
        description: `CID: ${res.cid.slice(0, 20)}…`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Upload Failed",
        description: err instanceof Error ? err.message : "Error uploading CoA",
      });
    } finally {
      setUploading(false);
    }
  };

  const prepareStep3 = async () => {
    const { batchManager } = await getReadContracts();
    const nextId = Number(await batchManager.getBatchCount()) + 1;
    const serials = generateUnitSerials(nextId, Math.max(1, Math.min(quantity, 500)), serialPrefix);
    const tree = buildUnitMerkleTree(nextId, serials);
    setPreviewBatchId(nextId);
    setGeneratedSerials(serials);
    setMerkleRoot(tree.root);
    setStep(3);
  };

  const handleMintBatch = async () => {
    if (!signer || !certificateCID || !selectedDrug) return;
    const { batchManager: readBm, provider } = await getReadContracts();
    const latestBlock = await provider.getBlock("latest");
    const chainNow = latestBlock ? latestBlock.timestamp : Math.floor(Date.now() / 1000);

    // Recompute exact nextBatchId right before signing so Merkle leaves always match minted batchId
    const nextId = Number(await readBm.getBatchCount()) + 1;
    const serials = generateUnitSerials(nextId, quantity, serialPrefix);
    const tree = buildUnitMerkleTree(nextId, serials);

    const mfgDate = chainNow - 60;
    const expiryDate = chainNow + expiryDays * 86400;

    const res = await executeTx(
      `Mint Batch #${nextId} (${selectedDrug.name})`,
      async () => {
        const { batchManager } = await getWriteContracts(signer);
        return batchManager.createBatch({
          drugId: BigInt(selectedDrug.drugId),
          mfgDate: BigInt(mfgDate),
          expiryDate: BigInt(expiryDate),
          quantity,
          minTemp: Math.round(Number(minTempC) * 10),
          maxTemp: Math.round(Number(maxTempC) * 10),
          certificateCID,
          unitsMerkleRoot: tree.root,
        });
      },
      {
        successMessage: `ERC-721 Batch #${nextId} minted with ${quantity} Merkle-verified unit serials!`,
      },
    );

    if (res) {
      await api.registerBatchSerials(nextId, serials).catch(() => {});
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
      setMintedResult({
        batchId: nextId,
        drugName: selectedDrug.name,
        expiryDate,
        merkleRoot: tree.root,
        serials,
        txHash: res.hash,
      });
      setQrOpen(true);
    }
  };

  if (isLoading) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Could not load drug catalog." onRetry={() => void refetch()} />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Create Medicine Batch Wizard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mint a serialized ERC-721 batch token with an IPFS Certificate of Analysis and client-side
          unit Merkle tree.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { num: 1, title: "1. Batch Details" },
          { num: 2, title: "2. CoA to IPFS" },
          { num: 3, title: "3. Merkle & Mint" },
        ].map((s) => (
          <div
            key={s.num}
            className={`rounded-xl border px-4 py-3 text-center text-xs font-bold transition-colors ${
              step === s.num
                ? "border-primary bg-primary text-primary-foreground"
                : step > s.num
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-border bg-card text-muted-foreground"
            }`}
          >
            {s.title}
          </div>
        ))}
      </div>

      {mintedResult && (
        <Card className="space-y-4 border-success/40 bg-success/5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 text-success" />
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Batch #{mintedResult.batchId} Minted Successfully!
                </h2>
                <p className="text-xs text-muted-foreground">
                  {mintedResult.drugName} • {mintedResult.serials.length} serialized units
                </p>
              </div>
            </div>
            <Button onClick={() => setQrOpen(true)}>
              <QrCode className="h-4 w-4" /> Print / Download QR Labels
            </Button>
          </div>
          <BlockchainProofChip hash={mintedResult.txHash} type="tx" label="Mint Tx" />
        </Card>
      )}

      {step === 1 && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-foreground">Step 1: Formulation & Cold-Chain Bounds</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wiz-drug">Registered Pharmaceutical Drug</Label>
              <Select
                id="wiz-drug"
                value={selectedDrug?.drugId || drugId}
                onChange={(e) => setDrugId(e.target.value)}
              >
                {drugs.map((d: any) => (
                  <option key={d.drugId} value={d.drugId}>
                    #{d.drugId} — {d.name} ({d.approvalNo}) — {d.storageConditions}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wiz-qty">Serialized Unit Quantity</Label>
              <Input
                id="wiz-qty"
                type="number"
                min={1}
                max={500}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wiz-exp">Shelf Life (Days from Today)</Label>
              <Input
                id="wiz-exp"
                type="number"
                min={7}
                max={1825}
                value={expiryDays}
                onChange={(e) => setExpiryDays(Math.max(7, Number(e.target.value)))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wiz-min">Min Safe Temp (°C)</Label>
              <Input
                id="wiz-min"
                type="number"
                step="0.5"
                value={minTempC}
                onChange={(e) => setMinTempC(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wiz-max">Max Safe Temp (°C)</Label>
              <Input
                id="wiz-max"
                type="number"
                step="0.5"
                value={maxTempC}
                onChange={(e) => setMaxTempC(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wiz-prefix">Unit Serial Prefix</Label>
              <Input
                id="wiz-prefix"
                value={serialPrefix}
                onChange={(e) => setSerialPrefix(e.target.value.toUpperCase().slice(0, 8))}
                placeholder="PHC"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              onClick={() => setStep(2)}
              disabled={Number(minTempC) >= Number(maxTempC) || !selectedDrug}
            >
              Continue to Certificate Upload
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-foreground">
            Step 2: Upload Quality Certificate (CoA) to IPFS
          </h2>
          <p className="text-sm text-muted-foreground">
            Only the cryptographic IPFS CID is stored on-chain. Upload a PDF/JSON lab certificate or
            generate a signed GMP Certificate of Analysis below.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium hover:bg-muted">
              <FileUp className="h-4 w-4 text-primary" />
              {uploading ? "Uploading…" : "Upload Certificate File"}
              <input type="file" className="hidden" onChange={handleUploadFile} disabled={uploading} />
            </label>

            <Button type="button" variant="secondary" disabled={uploading} onClick={handleGenerateSignedCoa}>
              <Sparkles className="h-4 w-4" />
              Generate & Pin GMP CoA JSON
            </Button>
          </div>

          {certificateCID && (
            <div className="rounded-xl border border-success/35 bg-success/10 p-4 text-sm space-y-1">
              <p className="font-semibold text-foreground">
                Pinned: {certFilename} ({certMode === "pinata" ? "Pinata IPFS" : "DEV MODE Local Hash Store"})
              </p>
              <BlockchainProofChip hash={certificateCID} type="cid" label="CID" />
            </div>
          )}

          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button disabled={!certificateCID} onClick={() => void prepareStep3()}>
              Build Merkle Tree & Review
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-foreground">
              Step 3: Review Client-Side Unit Merkle Tree & Mint Batch NFT
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Next Token / Batch ID</p>
              <p className="font-mono font-bold text-primary">#{previewBatchId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Drug Formulation</p>
              <p className="font-semibold text-foreground">{selectedDrug?.name}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Quantity & Safe Range</p>
              <p className="font-semibold text-foreground">
                {quantity} units • {minTempC}°C to {maxTempC}°C
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Certificate CID</p>
              <p className="truncate font-mono text-xs">{certificateCID}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-muted-foreground">Computed Units Merkle Root</p>
              <p className="break-all font-mono text-xs font-semibold text-foreground">{merkleRoot}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Sample Generated Unit Serials ({generatedSerials.length} total)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {generatedSerials.slice(0, 8).map((s) => (
                <span key={s} className="rounded-lg border border-border bg-background px-2 py-1 font-mono text-xs">
                  {s}
                </span>
              ))}
              {generatedSerials.length > 8 && (
                <span className="px-2 py-1 text-xs text-muted-foreground">
                  +{generatedSerials.length - 8} more…
                </span>
              )}
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button onClick={() => void handleMintBatch()} disabled={!signer}>
              <PackagePlus className="h-4 w-4" /> Confirm & Mint ERC-721 Batch
            </Button>
          </div>
        </Card>
      )}

      {mintedResult && (
        <QRLabelModal
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          batchId={mintedResult.batchId}
          drugName={mintedResult.drugName}
          manufacturerName={profile?.name || "Approved Manufacturer"}
          expiryDate={mintedResult.expiryDate}
          merkleRoot={mintedResult.merkleRoot}
          serials={mintedResult.serials}
        />
      )}
    </div>
  );
}
