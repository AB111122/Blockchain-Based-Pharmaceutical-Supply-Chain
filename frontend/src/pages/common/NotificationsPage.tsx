import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, AlertTriangle, Bell, CheckCheck, Info } from "lucide-react";
import { api } from "@/lib/api";
import { useWalletStore } from "@/store/useWalletStore";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { formatDateTime } from "@/lib/utils";
import { Button, Card } from "@/components/ui/primitives";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/StateViews";

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { address, profile } = useWalletStore();
  const { setUnreadCount } = useRealtimeStore();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifications", profile?.role, address],
    queryFn: () =>
      api.getNotifications({
        role: profile?.role,
        wallet: address || undefined,
      }),
  });

  const handleMarkRead = async (id: number) => {
    await api.markNotificationRead(id);
    const currentUnread = (data?.notifications || []).filter((n: any) => !n.read && n.id !== id).length;
    setUnreadCount(currentUnread);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const handleReadAll = async () => {
    await api.markAllNotificationsRead();
    setUnreadCount(0);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  if (isLoading) return <LoadingState rows={4} />;
  if (isError) return <ErrorState message="Could not load notifications." onRetry={() => void refetch()} />;

  const notifications = data?.notifications || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Real-Time Notifications
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live supply-chain alerts streamed from the blockchain event indexer over WebSocket.
          </p>
        </div>
        {notifications.some((n: any) => !n.read) && (
          <Button size="sm" variant="outline" onClick={() => void handleReadAll()}>
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title="All Caught Up"
          description="No notifications have been triggered for your role yet."
          icon={Bell}
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n: any) => (
            <Card
              key={n.id}
              className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                !n.read ? "border-primary/40 bg-primary/5" : ""
              }`}
            >
              <div className="flex items-start gap-3">
                {n.severity === "danger" ? (
                  <AlertOctagon className="mt-0.5 h-5 w-5 text-danger shrink-0" />
                ) : n.severity === "warning" ? (
                  <AlertTriangle className="mt-0.5 h-5 w-5 text-warning shrink-0" />
                ) : (
                  <Info className="mt-0.5 h-5 w-5 text-primary shrink-0" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-foreground">{n.title}</p>
                    {!n.read && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                        NEW
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {n.txHash && <BlockchainProofChip hash={n.txHash} type="tx" />}
                {n.batchId && (
                  <Link to={`/batches/${n.batchId}`}>
                    <Button size="sm" variant="outline">
                      Batch #{n.batchId}
                    </Button>
                  </Link>
                )}
                {!n.read && (
                  <Button size="sm" variant="ghost" onClick={() => void handleMarkRead(n.id)}>
                    Mark Read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
