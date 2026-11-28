import { create } from "zustand";
import { api } from "@/lib/api";

export interface LiveEventItem {
  id?: number;
  contractName: string;
  eventName: string;
  summary: string;
  txHash: string;
  blockNumber: number;
  timestamp: string;
}

interface RealtimeState {
  wsConnected: boolean;
  liveEvents: LiveEventItem[];
  unreadCount: number;
  ipfsDevMode: boolean;
  ipfsLabel: string;
  ipfsGatewayBase: string;
  demoProgress: any[];
  setWsConnected: (connected: boolean) => void;
  pushLiveEvent: (ev: LiveEventItem) => void;
  pushDemoProgress: (step: any) => void;
  clearDemoProgress: () => void;
  setUnreadCount: (count: number) => void;
  incrementUnread: () => void;
  loadIpfsStatus: () => Promise<void>;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  wsConnected: false,
  liveEvents: [],
  unreadCount: 0,
  ipfsDevMode: false,
  ipfsLabel: "",
  ipfsGatewayBase: "/api/ipfs",
  demoProgress: [],

  setWsConnected: (wsConnected) => set({ wsConnected }),
  pushLiveEvent: (ev) =>
    set((s) => ({
      liveEvents: [ev, ...s.liveEvents.filter((x) => x.txHash !== ev.txHash || x.eventName !== ev.eventName)].slice(
        0,
        30,
      ),
    })),
  pushDemoProgress: (step) => set((s) => ({ demoProgress: [...s.demoProgress, step] })),
  clearDemoProgress: () => set({ demoProgress: [] }),
  setUnreadCount: (unreadCount) => set({ unreadCount }),
  incrementUnread: () => set((s) => ({ unreadCount: s.unreadCount + 1 })),
  loadIpfsStatus: async () => {
    try {
      const status = await api.getIpfsStatus();
      set({
        ipfsDevMode: status.isDevMode,
        ipfsLabel: status.label,
        ipfsGatewayBase: status.gatewayBase,
      });
    } catch {
      // ignore offline
    }
  },
}));
