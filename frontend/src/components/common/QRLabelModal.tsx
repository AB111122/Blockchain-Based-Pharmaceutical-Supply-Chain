import { useRef, useState } from "react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { Download, Printer } from "lucide-react";
import { Button, DialogModal } from "@/components/ui/primitives";
import { exportBatchQrPdf } from "@/lib/exportPdf";
import { formatDate } from "@/lib/utils";

export function QRLabelModal({
  open,
  onClose,
  batchId,
  drugName,
  manufacturerName,
  expiryDate,
  merkleRoot,
  serials,
}: {
  open: boolean;
  onClose: () => void;
  batchId: number;
  drugName: string;
  manufacturerName: string;
  expiryDate: string | number;
  merkleRoot: string;
  serials: string[];
}) {
  const [tab, setTab] = useState<"single" | "bulk">("single");
  const canvasWrapRef = useRef<HTMLDivElement>(null);

  const batchVerifyUrl = `${window.location.origin}/verify?batchId=${batchId}`;

  const handleDownloadPdf = () => {
    const canvas = canvasWrapRef.current?.querySelector("canvas");
    const qrDataUrl = canvas ? canvas.toDataURL("image/png") : undefined;
    exportBatchQrPdf({
      batchId,
      drugName,
      manufacturerName,
      expiryDate,
      merkleRoot,
      serials: serials.length ? serials : [`BATCH-${batchId}`],
      qrDataUrl,
    });
  };

  return (
    <DialogModal
      open={open}
      onClose={onClose}
      title={`QR Verification Labels — Batch #${batchId}`}
      description="Scan any label to verify on-chain provenance and unit authenticity without a wallet."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1">
            <button
              type="button"
              onClick={() => setTab("single")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === "single" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              Master Batch Label
            </button>
            <button
              type="button"
              onClick={() => setTab("bulk")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === "bulk" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              Bulk Unit Labels ({serials.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print
            </Button>
            <Button size="sm" onClick={handleDownloadPdf}>
              <Download className="h-4 w-4" />
              Download PDF Sheet
            </Button>
          </div>
        </div>

        {/* Hidden high-res canvas for PDF export */}
        <div ref={canvasWrapRef} className="hidden">
          <QRCodeCanvas value={batchVerifyUrl} size={256} includeMargin />
        </div>

        {tab === "single" ? (
          <div className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-background/60 p-6 sm:flex-row">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <QRCodeSVG value={batchVerifyUrl} size={172} includeMargin />
            </div>
            <div className="space-y-1.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                PharmaChain Verified Batch
              </p>
              <h3 className="text-xl font-bold text-foreground">
                Batch #{batchId} — {drugName}
              </h3>
              <p className="text-muted-foreground">Manufacturer: {manufacturerName}</p>
              <p className="text-muted-foreground">Expiry: {formatDate(expiryDate)}</p>
              <p className="text-muted-foreground">Serialized Units: {serials.length || "On-chain"}</p>
              <p className="break-all font-mono text-[11px] text-muted-foreground">
                Merkle Root: {merkleRoot}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid max-h-96 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3">
            {serials.slice(0, 60).map((serial) => {
              const unitUrl = `${window.location.origin}/verify?batchId=${batchId}&serial=${encodeURIComponent(serial)}`;
              return (
                <div
                  key={serial}
                  className="flex flex-col items-center rounded-xl border border-border bg-background/70 p-3 text-center"
                >
                  <div className="rounded-lg bg-white p-2">
                    <QRCodeSVG value={unitUrl} size={104} />
                  </div>
                  <p className="mt-2 font-mono text-xs font-semibold text-foreground">{serial}</p>
                  <p className="text-[11px] text-muted-foreground truncate w-full">{drugName}</p>
                </div>
              );
            })}
            {serials.length > 60 && (
              <p className="col-span-full text-center text-xs text-muted-foreground">
                Showing first 60 labels in preview. Download PDF Sheet for all {serials.length} unit labels.
              </p>
            )}
          </div>
        )}
      </div>
    </DialogModal>
  );
}
