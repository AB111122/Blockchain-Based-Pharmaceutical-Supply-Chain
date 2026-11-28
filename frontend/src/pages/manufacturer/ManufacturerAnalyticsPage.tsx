import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertOctagon, Factory, Globe2, PackageCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useWalletStore } from "@/store/useWalletStore";
import { formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { AnimatedCounter, EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

export function ManufacturerAnalyticsPage() {
  const { address } = useWalletStore();

  const { data: overview, isLoading: l1, isError: e1, refetch } = useQuery({
    queryKey: ["overview"],
    queryFn: api.getOverview,
  });

  const { data: myBatchesData, isLoading: l2 } = useQuery({
    queryKey: ["batches", "manufacturer", address],
    queryFn: () => api.getBatches({ manufacturer: address || undefined }),
  });

  if (l1 || l2) return <LoadingState rows={3} />;
  if (e1 || !overview) return <ErrorState message="Failed to load manufacturer analytics." onRetry={() => void refetch()} />;

  const batches = myBatchesData?.batches || [];
  const totalUnits = batches.reduce((acc: number, b: any) => acc + b.quantity, 0);
  const dispensedUnits = batches.reduce(
    (acc: number, b: any) => acc + (b.quantity - b.remainingQuantity),
    0,
  );
  const recalls = batches.filter((b: any) => b.status === "Recalled");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Production & Distribution Analytics
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track minted batch output, downstream geographic distribution, and recall compliance.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Total Batches Produced <Factory className="h-4 w-4 text-primary" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={batches.length} />
          </p>
          <p className="text-xs text-muted-foreground">{totalUnits.toLocaleString()} serialized units minted</p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Patient Units Dispensed <PackageCheck className="h-4 w-4 text-success" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={dispensedUnits} />
          </p>
          <p className="text-xs text-muted-foreground">Verified via Merkle proofs at pharmacies</p>
        </Card>

        <Card className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recalled Batches <AlertOctagon className="h-4 w-4 text-danger" />
          </div>
          <p className="text-3xl font-extrabold text-foreground">
            <AnimatedCounter value={recalls.length} />
          </p>
          <p className="text-xs text-muted-foreground">Historical safety recalls</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
            Monthly Production Volume
          </h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.charts.batchesByMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.6} />
                <XAxis dataKey="month" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <YAxis allowDecimals={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
              Regional Custody Distribution
            </h2>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.charts.regionalDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.6} />
                <XAxis type="number" allowDecimals={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <YAxis
                  dataKey="region"
                  type="category"
                  width={120}
                  fontSize={11}
                  stroke="hsl(var(--muted-foreground))"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "12px",
                  }}
                />
                <Bar dataKey="batches" fill="#10b981" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-bold text-foreground">Recall History</h2>
        {recalls.length === 0 ? (
          <EmptyState
            title="Zero Recalls Recorded"
            description="None of your manufactured batches have been recalled."
            icon={AlertOctagon}
          />
        ) : (
          <div className="space-y-2.5">
            {recalls.map((b: any) => (
              <div
                key={b.batchId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/5 p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-primary">Batch #{b.batchId}</span>
                    <span className="font-semibold text-foreground">{b.drug?.name}</span>
                    <StatusBadge status="Recalled" />
                  </div>
                  <p className="mt-1 text-xs text-danger">{b.recallReason}</p>
                </div>
                <span className="text-xs text-muted-foreground">Exp: {formatDate(b.expiryDate)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
