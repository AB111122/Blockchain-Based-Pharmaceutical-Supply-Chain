import { create } from "zustand";
import { ethers } from "ethers";
import {
  EXPECTED_CHAIN_ID,
  getReadContracts,
  getReadProvider,
  PARTICIPANT_STATUS_NAMES,
  ROLE_NAMES,
  RPC_URL,
} from "@/lib/blockchain";

export type WalletMode = "metamask" | "walletconnect" | "local-rpc" | null;

export interface OnChainParticipantProfile {
  wallet: string;
  role: string;
  status: string;
  name: string;
  licenseNo: string;
  location: string;
  isAdmin: boolean;
  isApproved: boolean;
}

interface WalletState {
  address: string | null;
  chainId: number | null;
  mode: WalletMode;
  signer: ethers.Signer | null;
  profile: OnChainParticipantProfile | null;
  connecting: boolean;
  error: string | null;
  isWrongNetwork: boolean;
  connectMetaMask: () => Promise<OnChainParticipantProfile | null>;
  connectWalletConnect: () => Promise<OnChainParticipantProfile | null>;
  connectLocalDemoAccount: (address: string) => Promise<OnChainParticipantProfile | null>;
  switchNetwork: () => Promise<void>;
  refreshProfile: () => Promise<OnChainParticipantProfile | null>;
  disconnect: () => void;
  restoreSession: () => Promise<void>;
}

declare global {
  interface Window {
    ethereum?: any;
  }
}

async function fetchOnChainProfile(address: string): Promise<OnChainParticipantProfile> {
  const { roleRegistry } = await getReadContracts();
  const [p, isAdmin, isApproved] = await Promise.all([
    roleRegistry.getParticipant(address),
    roleRegistry.isAdmin(address),
    roleRegistry.isApproved(address),
  ]);

  const role = isAdmin ? "Admin" : ROLE_NAMES[Number(p.role)] || "None";
  const status = PARTICIPANT_STATUS_NAMES[Number(p.status)] || "None";

  return {
    wallet: address,
    role: isApproved || isAdmin ? role : "None",
    status,
    name: p.name || "",
    licenseNo: p.licenseNo || "",
    location: p.location || "",
    isAdmin,
    isApproved,
  };
}

export function getDashboardRouteForRole(role?: string | null): string {
  switch (role) {
    case "Admin":
      return "/admin";
    case "Manufacturer":
      return "/manufacturer";
    case "Distributor":
    case "Wholesaler":
      return "/logistics";
    case "Pharmacy":
      return "/pharmacy";
    default:
      return "/connect";
  }
}

export const useWalletStore = create<WalletState>((set, get) => ({
  address: null,
  chainId: null,
  mode: null,
  signer: null,
  profile: null,
  connecting: false,
  error: null,
  isWrongNetwork: false,

  connectMetaMask: async () => {
    if (!window.ethereum) {
      const msg = "MetaMask was not detected. Install MetaMask or connect using a local Hardhat demo signer.";
      set({ error: msg });
      throw new Error(msg);
    }

    set({ connecting: true, error: null });
    try {
      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      await browserProvider.send("eth_requestAccounts", []);
      const signer = await browserProvider.getSigner();
      const address = await signer.getAddress();
      const net = await browserProvider.getNetwork();
      const chainId = Number(net.chainId);
      const isWrongNetwork = chainId !== EXPECTED_CHAIN_ID;

      const profile = isWrongNetwork ? null : await fetchOnChainProfile(address);

      localStorage.setItem("pharmachain-wallet-mode", "metamask");
      localStorage.removeItem("pharmachain-local-address");

      // Subscribe to account / chain changes
      window.ethereum.removeAllListeners?.("accountsChanged");
      window.ethereum.removeAllListeners?.("chainChanged");
      window.ethereum.on?.("accountsChanged", (accounts: string[]) => {
        if (!accounts.length) {
          get().disconnect();
        } else {
          void get().connectMetaMask();
        }
      });
      window.ethereum.on?.("chainChanged", () => {
        void get().connectMetaMask();
      });

      set({
        address,
        chainId,
        mode: "metamask",
        signer,
        profile,
        isWrongNetwork,
        connecting: false,
      });
      return profile;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to connect MetaMask";
      set({ connecting: false, error: message });
      throw err;
    }
  },

  connectWalletConnect: async () => {
    const projectId = (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || "").trim();
    if (!projectId) {
      const msg =
        "WalletConnect Project ID (VITE_WALLETCONNECT_PROJECT_ID) is not set in .env. Use MetaMask or a local Hardhat role signer.";
      set({ error: msg });
      throw new Error(msg);
    }

    set({ connecting: true, error: null });
    try {
      const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
      const wcProvider = await EthereumProvider.init({
        projectId,
        chains: [EXPECTED_CHAIN_ID],
        optionalChains: [11155111, 31337],
        showQrModal: true,
        rpcMap: { [EXPECTED_CHAIN_ID]: RPC_URL },
      });
      await wcProvider.enable();
      const browserProvider = new ethers.BrowserProvider(wcProvider as any);
      const signer = await browserProvider.getSigner();
      const address = await signer.getAddress();
      const net = await browserProvider.getNetwork();
      const chainId = Number(net.chainId);
      const isWrongNetwork = chainId !== EXPECTED_CHAIN_ID;
      const profile = isWrongNetwork ? null : await fetchOnChainProfile(address);

      set({
        address,
        chainId,
        mode: "walletconnect",
        signer,
        profile,
        isWrongNetwork,
        connecting: false,
      });
      return profile;
    } catch (err) {
      const message = err instanceof Error ? err.message : "WalletConnect connection failed";
      set({ connecting: false, error: message });
      throw err;
    }
  },

  connectLocalDemoAccount: async (address: string) => {
    set({ connecting: true, error: null });
    try {
      const rpcProvider = getReadProvider();
      const signer = await rpcProvider.getSigner(address);
      const net = await rpcProvider.getNetwork();
      const chainId = Number(net.chainId);
      const profile = await fetchOnChainProfile(address);

      localStorage.setItem("pharmachain-wallet-mode", "local-rpc");
      localStorage.setItem("pharmachain-local-address", address);

      set({
        address,
        chainId,
        mode: "local-rpc",
        signer,
        profile,
        isWrongNetwork: chainId !== EXPECTED_CHAIN_ID,
        connecting: false,
      });
      return profile;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to connect local Hardhat signer";
      set({ connecting: false, error: message });
      throw err;
    }
  },

  switchNetwork: async () => {
    if (!window.ethereum) return;
    const hexChainId = `0x${EXPECTED_CHAIN_ID.toString(16)}`;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId }],
      });
    } catch (err: any) {
      if (err?.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: hexChainId,
              chainName: EXPECTED_CHAIN_ID === 31337 ? "Hardhat Localhost (31337)" : "Sepolia Testnet",
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              rpcUrls: [RPC_URL],
            },
          ],
        });
      }
    }
    await get().connectMetaMask();
  },

  refreshProfile: async () => {
    const { address, isWrongNetwork } = get();
    if (!address || isWrongNetwork) return null;
    try {
      const profile = await fetchOnChainProfile(address);
      set({ profile });
      return profile;
    } catch {
      return null;
    }
  },

  disconnect: () => {
    localStorage.removeItem("pharmachain-wallet-mode");
    localStorage.removeItem("pharmachain-local-address");
    set({
      address: null,
      chainId: null,
      mode: null,
      signer: null,
      profile: null,
      isWrongNetwork: false,
      error: null,
    });
  },

  restoreSession: async () => {
    const mode = localStorage.getItem("pharmachain-wallet-mode");
    const localAddr = localStorage.getItem("pharmachain-local-address");
    try {
      if (mode === "local-rpc" && localAddr) {
        await get().connectLocalDemoAccount(localAddr);
      } else if (mode === "metamask" && window.ethereum) {
        const accounts = await window.ethereum.request({ method: "eth_accounts" });
        if (accounts && accounts.length > 0) {
          await get().connectMetaMask();
        }
      }
    } catch {
      // ignore silent restore failures
    }
  },
}));
