import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function truncateHash(value?: string | null, start = 6, end = 4): string {
  if (!value) return "—";
  if (value.length <= start + end + 3) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

export function formatTemp(scaled: number | bigint): string {
  return `${(Number(scaled) / 10).toFixed(1)}°C`;
}

export function formatDate(value?: string | number | Date | null): string {
  if (!value) return "—";
  const d = typeof value === "number" ? new Date(value * (value < 1e12 ? 1000 : 1)) : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(value?: string | number | Date | null): string {
  if (!value) return "—";
  const d = typeof value === "number" ? new Date(value * (value < 1e12 ? 1000 : 1)) : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function daysUntil(dateInput: string | number | Date): number {
  const target =
    typeof dateInput === "number"
      ? new Date(dateInput * (dateInput < 1e12 ? 1000 : 1))
      : new Date(dateInput);
  return Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function explorerTxUrl(txHash: string): string | null {
  const base = (import.meta.env.VITE_EXPLORER_URL || "").trim();
  if (!base) return null;
  return `${base.replace(/\/$/, "")}/tx/${txHash}`;
}

export function explorerAddressUrl(address: string): string | null {
  const base = (import.meta.env.VITE_EXPLORER_URL || "").trim();
  if (!base) return null;
  return `${base.replace(/\/$/, "")}/address/${address}`;
}

const KNOWN_ERROR_MESSAGES: Record<string, string> = {
  Unauthorized: "Your connected wallet does not have permission for this action.",
  DuplicateApprovalNumber: "A drug with this regulatory approval number is already registered.",
  InvalidStatusTransition: "This status transition is not permitted by the supply-chain state machine.",
  InvalidNextRole: "The selected recipient does not have the required next supply-chain role.",
  ParticipantNotApproved: "Participant is not approved in RoleRegistry.",
  ParticipantAlreadyExists: "This wallet already has an active or pending registration.",
  BatchAlreadyExpired: "This batch has expired and cannot be transferred or dispensed.",
  BatchIsRecalled: "This batch has been recalled and is permanently locked.",
  BatchIsFlagged: "This batch is flagged due to a compliance/cold-chain issue. Regulator resolution required.",
  InvalidUnitProof: "Unit serial failed cryptographic Merkle proof verification.",
  UnitAlreadyDispensed: "This unit serial has already been dispensed and cannot be dispensed twice.",
  InvalidTimestamp: "Telemetry timestamp is outside the allowed drift window from block time.",
  DirectTransferNotAllowed: "Direct ERC-721 transfers are disabled; use the two-step custody handshake.",
  NotBatchOwner: "Only the current custody holder can perform this action.",
  NotTransferReceiver: "Only the designated recipient can accept or reject this shipment.",
  SelfTransferNotAllowed: "You cannot transfer a batch to your own address.",
};

export function parseContractError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("ACTION_REJECTED") || raw.includes("user rejected")) {
    return "Transaction was cancelled in your wallet.";
  }
  for (const [key, friendly] of Object.entries(KNOWN_ERROR_MESSAGES)) {
    if (raw.includes(key)) return friendly;
  }
  const reasonMatch = raw.match(/reason="([^"]+)"/);
  if (reasonMatch) return reasonMatch[1];
  const shortMatch = raw.match(/execution reverted: ([^\n]+)/);
  if (shortMatch) return shortMatch[1];
  return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw;
}
