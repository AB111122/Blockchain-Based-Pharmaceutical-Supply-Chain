import { useState } from "react";
import { Check, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { cn, explorerAddressUrl, explorerTxUrl, truncateHash } from "@/lib/utils";

export function BlockchainProofChip({
  hash,
  type = "tx",
  label,
  className,
}: {
  hash?: string | null;
  type?: "tx" | "address" | "cid";
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  if (!hash) {
    return (
      <span className="inline-flex items-center rounded-lg bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
        Pending Proof
      </span>
    );
  }

  const explorerHref =
    type === "tx" ? explorerTxUrl(hash) : type === "address" ? explorerAddressUrl(hash) : null;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1 font-mono text-xs text-foreground",
        className,
      )}
      title={hash}
    >
      <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
      {label && <span className="font-sans text-[11px] font-medium text-muted-foreground">{label}:</span>}
      <span>{truncateHash(hash, 8, 6)}</span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy ${type} hash`}
        className="rounded p-0.5 text-muted-foreground hover:bg-primary/10 hover:text-primary"
      >
        {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
      </button>
      {explorerHref && (
        <a
          href={explorerHref}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          aria-label="Open in block explorer"
          className="rounded p-0.5 text-muted-foreground hover:bg-primary/10 hover:text-primary"
        >
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </span>
  );
}
