import { create } from "zustand";
import confetti from "canvas-confetti";
import { parseContractError } from "@/lib/utils";

export type TxModalStatus = "idle" | "pending" | "confirming" | "confirmed" | "failed";

export interface ToastItem {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  description?: string;
}

interface TxState {
  modalOpen: boolean;
  status: TxModalStatus;
  title: string;
  description: string;
  txHash: string | null;
  error: string | null;
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  closeModal: () => void;
  executeTx: <T>(
    title: string,
    action: () => Promise<{ wait: () => Promise<any>; hash: string }>,
    options?: {
      successMessage?: string;
      celebrate?: boolean;
      onConfirmed?: (receipt: any) => Promise<T> | T;
    },
  ) => Promise<{ hash: string; receipt: any; result?: T } | null>;
}

export const useTxStore = create<TxState>((set, get) => ({
  modalOpen: false,
  status: "idle",
  title: "",
  description: "",
  txHash: null,
  error: null,
  toasts: [],

  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 5200);
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  closeModal: () => {
    set({ modalOpen: false, status: "idle", txHash: null, error: null });
  },

  executeTx: async (title, action, options) => {
    set({
      modalOpen: true,
      status: "pending",
      title,
      description: "Awaiting signature and broadcasting transaction to the blockchain…",
      txHash: null,
      error: null,
    });

    try {
      const tx = await action();
      set({
        status: "confirming",
        txHash: tx.hash,
        description: "Transaction broadcasted. Waiting for on-chain block confirmation…",
      });

      const receipt = await tx.wait();
      let result: any;
      if (options?.onConfirmed) {
        result = await options.onConfirmed(receipt);
      }

      set({
        status: "confirmed",
        txHash: tx.hash,
        description: options?.successMessage || "Transaction confirmed and anchored on-chain.",
      });

      get().addToast({
        type: "success",
        title,
        description: options?.successMessage || `Confirmed in block #${receipt?.blockNumber ?? "—"}`,
      });

      if (options?.celebrate !== false) {
        try {
          confetti({
            particleCount: 55,
            spread: 60,
            origin: { y: 0.65 },
            colors: ["#0d9488", "#10b981", "#0284c7", "#f59e0b"],
          });
        } catch {
          // ignore confetti errors in non-canvas environments
        }
      }

      return { hash: tx.hash, receipt, result };
    } catch (err) {
      const message = parseContractError(err);
      set({
        status: "failed",
        error: message,
        description: message,
      });
      get().addToast({
        type: "error",
        title: `${title} Failed`,
        description: message,
      });
      return null;
    }
  },
}));
