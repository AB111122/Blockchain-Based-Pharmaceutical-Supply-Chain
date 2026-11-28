import { motion } from "framer-motion";
import { MapPin, Clock, UserCheck } from "lucide-react";
import { formatDateTime, truncateHash } from "@/lib/utils";
import { StatusBadge } from "./StatusBadge";
import { BlockchainProofChip } from "./BlockchainProofChip";

export interface TimelineEvent {
  id?: string | number;
  eventName: string;
  status?: string | null;
  actor: string;
  actorInfo?: { name?: string; role?: string; location?: string } | null;
  details?: string | null;
  txHash?: string | null;
  timestamp: string | number;
}

export function BatchTimeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) {
    return <p className="text-sm text-muted-foreground">No on-chain lifecycle events recorded yet.</p>;
  }

  return (
    <div className="relative pl-6">
      {/* Animated vertical spine */}
      <motion.div
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={{ duration: 0.65, ease: "easeOut" }}
        style={{ originY: 0 }}
        className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-gradient-to-b from-primary via-primary/50 to-border"
      />

      <div className="space-y-5">
        {events.map((ev, idx) => (
          <motion.div
            key={ev.id ?? `${ev.eventName}-${idx}`}
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.08, duration: 0.35 }}
            className="relative"
          >
            <span className="absolute -left-[21px] top-1.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-primary bg-background shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            </span>

            <div className="rounded-xl border border-border/80 bg-card/70 p-4 transition-colors hover:border-primary/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{ev.eventName}</span>
                  {ev.status && <StatusBadge status={ev.status} />}
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  {formatDateTime(ev.timestamp)}
                </span>
              </div>

              {ev.details && <p className="mt-1.5 text-sm text-muted-foreground">{ev.details}</p>}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <UserCheck className="h-3.5 w-3.5 text-primary" />
                    {ev.actorInfo?.name || truncateHash(ev.actor)}
                    {ev.actorInfo?.role && (
                      <span className="text-muted-foreground">({ev.actorInfo.role})</span>
                    )}
                  </span>
                  {ev.actorInfo?.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {ev.actorInfo.location}
                    </span>
                  )}
                </div>
                {ev.txHash && <BlockchainProofChip hash={ev.txHash} type="tx" />}
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
