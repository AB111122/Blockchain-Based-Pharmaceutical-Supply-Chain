import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Factory,
  Flag,
  PackageCheck,
  Pill,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Warehouse,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const STATUS_CONFIG: Record<
  string,
  { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  Manufactured: {
    label: "Manufactured",
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
    Icon: Factory,
  },
  QualityApproved: {
    label: "Quality Approved",
    className: "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25",
    Icon: ShieldCheck,
  },
  InTransit: {
    label: "In Transit",
    className: "bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25",
    Icon: Truck,
  },
  ReceivedByDistributor: {
    label: "At Distributor",
    className: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25",
    Icon: Truck,
  },
  ReceivedByWholesaler: {
    label: "At Wholesaler",
    className: "bg-teal-600/12 text-teal-800 dark:text-teal-200 border-teal-600/25",
    Icon: Warehouse,
  },
  ReceivedByPharmacy: {
    label: "At Pharmacy",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    Icon: Building2,
  },
  PartiallyDispensed: {
    label: "Partially Dispensed",
    className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
    Icon: Pill,
  },
  Dispensed: {
    label: "Dispensed",
    className: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200 border-emerald-600/30",
    Icon: PackageCheck,
  },
  Recalled: {
    label: "Recalled",
    className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
    Icon: AlertOctagon,
  },
  Expired: {
    label: "Expired",
    className: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
    Icon: Clock,
  },
  Flagged: {
    label: "Flagged",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35",
    Icon: Flag,
  },
  Rejected: {
    label: "Rejected",
    className: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    Icon: XCircle,
  },
  // Participant statuses
  Approved: {
    label: "Approved",
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    Icon: CheckCircle2,
  },
  Pending: {
    label: "Pending Review",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    Icon: Clock,
  },
  Revoked: {
    label: "Revoked",
    className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
    Icon: Ban,
  },
  // Verification verdicts
  AUTHENTIC: {
    label: "Authentic",
    className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    Icon: ShieldCheck,
  },
  SUSPICIOUS: {
    label: "Suspicious",
    className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
    Icon: ShieldAlert,
  },
  RECALLED: {
    label: "Recalled",
    className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
    Icon: AlertOctagon,
  },
  EXPIRED: {
    label: "Expired",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    Icon: AlertTriangle,
  },
  FLAGGED: {
    label: "Cold-Chain Flagged",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
    Icon: Flag,
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const cfg = STATUS_CONFIG[status] || {
    label: status || "Unknown",
    className: "bg-muted text-muted-foreground border-border",
    Icon: Clock,
  };
  const Icon = cfg.Icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        cfg.className,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {cfg.label}
    </span>
  );
}
