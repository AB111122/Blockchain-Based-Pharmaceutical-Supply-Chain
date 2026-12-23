import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { useWalletStore } from "@/store/useWalletStore";
import { getContractAddresses, getReadProvider } from "@/lib/blockchain";
import { api } from "@/lib/api";

function resolveWsUrl(): string | null {
  const configured = (import.meta.env.VITE_WS_URL || "").trim();
  if (configured) return configured;
  // Only auto-connect to same-origin /ws in local dev (Vite proxy); serverless deployments
  // such as Vercel Services rely on ethers provider.on + polling unless VITE_WS_URL is set.
  if (!import.meta.env.DEV) return null;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

export function useRealtimeSync() {
  const queryClient = useQueryClient();
  const { setWsConnected, pushLiveEvent, pushDemoProgress, incrementUnread, setUnreadCount, loadIpfsStatus } =
    useRealtimeStore();
  const { address, profile } = useWalletStore();

  useEffect(() => {
    void loadIpfsStatus();
  }, [loadIpfsStatus]);

  useEffect(() => {
    api
      .getNotifications({ role: profile?.role, wallet: address || undefined })
      .then((res) => {
        setUnreadCount(res.notifications.filter((n: any) => !n.read).length);
      })
      .catch(() => {});
  }, [address, profile?.role, setUnreadCount]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const wsUrl = resolveWsUrl();

    const connect = () => {
      if (disposed || !wsUrl) return;
      try {
        ws = new WebSocket(wsUrl);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (!disposed) {
            reconnectTimer = window.setTimeout(connect, 3000);
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === "CHAIN_EVENT") {
              pushLiveEvent(payload.data);
              void queryClient.invalidateQueries();
            } else if (payload.type === "NOTIFICATION") {
              incrementUnread();
              void queryClient.invalidateQueries({ queryKey: ["notifications"] });
              void queryClient.invalidateQueries({ queryKey: ["alerts"] });
            } else if (payload.type === "ALERT") {
              void queryClient.invalidateQueries({ queryKey: ["alerts"] });
              void queryClient.invalidateQueries({ queryKey: ["overview"] });
            } else if (payload.type === "DEMO_PROGRESS") {
              pushDemoProgress(payload.data);
              void queryClient.invalidateQueries();
            }
          } catch {
            // ignore malformed ws frame
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();

    // Direct ethers v6 provider.on contract event & block subscription + polling fallback
    let pollInterval: number | null = null;
    let lastSeenBlock = 0;
    let activeLogFilter: { address: string[] } | null = null;
    const provider = getReadProvider();

    const onBlock = (blockNumber: number) => {
      if (blockNumber > lastSeenBlock) {
        lastSeenBlock = blockNumber;
        void queryClient.invalidateQueries({ queryKey: ["overview"] });
      }
    };

    const onContractLog = () => {
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
      void queryClient.invalidateQueries({ queryKey: ["batches"] });
      void queryClient.invalidateQueries({ queryKey: ["alerts"] });
      void queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
    };

    try {
      provider.on("block", onBlock);
    } catch {
      // fallback to polling below
    }

    getContractAddresses()
      .then((addrs) => {
        if (disposed) return;
        activeLogFilter = {
          address: [
            addrs.RoleRegistry,
            addrs.DrugRegistry,
            addrs.BatchManager,
            addrs.ColdChainMonitor,
          ],
        };
        provider.on(activeLogFilter, onContractLog);
      })
      .catch(() => {
        // fallback to polling below
      });

    pollInterval = window.setInterval(async () => {
      try {
        const bn = await provider.getBlockNumber();
        if (bn > lastSeenBlock) {
          lastSeenBlock = bn;
          void queryClient.invalidateQueries({ queryKey: ["overview"] });
          void queryClient.invalidateQueries({ queryKey: ["batches"] });
        }
      } catch {
        // node offline
      }
    }, 8000);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pollInterval) clearInterval(pollInterval);
      ws?.close();
      try {
        provider.off("block", onBlock);
        if (activeLogFilter) {
          provider.off(activeLogFilter, onContractLog);
        }
      } catch {
        // ignore
      }
    };
  }, [queryClient, setWsConnected, pushLiveEvent, pushDemoProgress, incrementUnread]);
}
