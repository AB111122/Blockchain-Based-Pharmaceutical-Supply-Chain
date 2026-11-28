import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, Upload } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function QRScanner({
  onScan,
}: {
  onScan: (decodedText: string) => void;
}) {
  const rawId = useId().replace(/:/g, "");
  const elementId = `qr-reader-${rawId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = async () => {
    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop();
      }
      scannerRef.current?.clear();
    } catch {
      // ignore stop errors
    }
    setActive(false);
  };

  const startCamera = async () => {
    setError(null);
    try {
      const qr = new Html5Qrcode(elementId);
      scannerRef.current = qr;
      setActive(true);
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          onScan(decodedText);
          void stopCamera();
        },
        () => {
          // ignore per-frame scan misses
        },
      );
    } catch (err) {
      setActive(false);
      setError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. You can upload a QR image or enter a Batch ID manually.`
          : "Camera unavailable. Upload a QR image or enter a Batch ID manually.",
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const qr = new Html5Qrcode(elementId);
      const decoded = await qr.scanFile(file, true);
      qr.clear();
      onScan(decoded);
    } catch {
      setError("Could not decode a valid QR code from that image.");
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {!active ? (
          <Button type="button" variant="outline" size="sm" onClick={startCamera}>
            <Camera className="h-4 w-4" />
            Scan with Camera
          </Button>
        ) : (
          <Button type="button" variant="danger" size="sm" onClick={stopCamera}>
            <CameraOff className="h-4 w-4" />
            Stop Camera
          </Button>
        )}

        <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card/80 px-3 text-xs font-medium text-foreground hover:bg-muted">
          <Upload className="h-3.5 w-3.5" />
          Upload QR Image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />
        </label>
      </div>

      <div
        id={elementId}
        className={active ? "mx-auto max-w-xs overflow-hidden rounded-xl border border-border" : "hidden"}
      />

      {error && (
        <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning-foreground dark:text-warning">
          {error}
        </p>
      )}
    </div>
  );
}
