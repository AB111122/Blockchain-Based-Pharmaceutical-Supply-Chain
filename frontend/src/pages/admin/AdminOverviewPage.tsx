import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertOctagon,
  Package,
  Radio,
  ShieldAlert,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { formatDateTime } from "@/lib/utils";
import { Card, Button } from "@/components/ui/primitives";
import { AnimatedCounter, EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";

export function AdminOverviewPage() {
  const { liveEvents, wsConnected } = useRealtimeStore();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["overview"],
    queryFn: api.getOverview,
  });

  if (isLoading) return <LoadingState rows={4} />;
  if (isError || !data) {
    return <ErrorState message="Failed to load regulator overview." onRetry={() => void refetch()} />;
  }

  const { kpis, charts, recentActivity } = data;
  const combinedFeed = [...liveEvents, ...(recentActivity || [])]
    .filter(
      (ev, index, self) =>
        index === self.findIndex((t) => t.txHash === ev.txHash && t.eventName === ev.eventName),
    )
    .slice(0, 12);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Regulatory Oversight Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time pharmaceutical supply-chain telemetry, participant licensing, and recall governance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/admin/participants">
            <Button size="sm" variant="outline">
              Pending Requests ({kpis.pendingParticipants})
            </Button>
          </Link>
          <Link to="/admin/alerts">
            <Button size="sm" variant="danger">
              Alerts Center ({kpis.tempBreaches + kpis.suspiciousScans})
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Total Batches <Package className="h-4 w-4 text-primary" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={kpis.totalBatches} />
          </p>
          <p className="text-xs text-muted-foreground">{kpis.totalDrugs} approved drug formulations</p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Active Participants <Users className="h-4 w-4 text-success" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={kpis.activeParticipants} />
          </p>
          <p className="text-xs text-muted-foreground">
            {kpis.pendingParticipants} pending license approvals
          </p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Cold-Chain / Flagged <ShieldAlert className="h-4 w-4 text-warning" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={kpis.flagged} />
          </p>
          <p className="text-xs text-muted-foreground">
            {kpis.tempBreaches} temperature breach events logged
          </p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recalls & Suspicious <AlertOctagon className="h-4 w-4 text-danger" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={kpis.recalls} />
          </p>
          <p className="text-xs text-muted-foreground">
            {kpis.suspiciousScans} suspicious verification scans
          </p>
        </Card>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
            Batches Minted / Month
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.batchesByMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.6} />
                <XAxis dataKey="month" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <YAxis allowDecimals={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
            Participants by Role
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.participantsByRole} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.6} />
                <XAxis type="number" allowDecimals={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <YAxis dataKey="role" type="category" width={92} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" fill="#0284c7" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
            Batch Compliance Health
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.healthBreakdown.filter((d: any) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {charts.healthBreakdown
                    .filter((d: any) => d.value > 0)
                    .map((entry: any, i: number) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-xs">
            {charts.healthBreakdown.map((item: any) => (
              <span key={item.name} className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name}: <strong className="text-foreground">{item.value}</strong>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Live WebSocket Activity Feed */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-foreground">Live On-Chain Activity Feed</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium">
            <Radio className={`h-3.5 w-3.5 ${wsConnected ? "text-success animate-pulse" : "text-warning"}`} />
            {wsConnected ? "Streaming via WebSocket" : "Synced"}
          </span>
        </div>

        {combinedFeed.length === 0 ? (
          <EmptyState
            title="No On-Chain Activity Indexed Yet"
            description="Transactions emitted by RoleRegistry, DrugRegistry, BatchManager, and ColdChainMonitor will stream here in real time."
            icon={Activity}
          />
        ) : (
          <div className="divide-y divide-border/70">
            {combinedFeed.map((ev: any, idx: number) => (
              <div
                key={`${ev.txHash}-${ev.eventName}-${idx}`}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                      {ev.contractName}.{ev.eventName}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Block #{ev.blockNumber} • {formatDateTime(ev.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-foreground">{ev.summary}</p>
                </div>
                <BlockchainProofChip hash={ev.txHash} type="tx" />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
