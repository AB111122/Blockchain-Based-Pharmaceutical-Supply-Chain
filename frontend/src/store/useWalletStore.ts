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
import {
  type Eip1193Provider,
  extractProviderErrorCode,
  findMetaMaskProvider,
  formatMetaMaskError,
} from "@/lib/metamask";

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

let activeInjectedProvider: Eip1193Provider | null = null;
let accountsChangedHandler: ((accounts: string[]) => void) | null = null;
let chainChangedHandler: (() => void) | null = null;

function detachProviderListeners() {
  if (activeInjectedProvider?.removeListener) {
    if (accountsChangedHandler) {
      activeInjectedProvider.removeListener("accountsChanged", accountsChangedHandler);
    }
    if (chainChangedHandler) {
      activeInjectedProvider.removeListener("chainChanged", chainChangedHandler);
    }
  }
  accountsChangedHandler = null;
  chainChangedHandler = null;
}

async function fetchOnChainProfile(
  address: string,
  preferredProvider?: ethers.Provider,
): Promise<OnChainParticipantProfile> {
  const tryLoad = async (provider?: ethers.Provider): Promise<OnChainParticipantProfile> => {
    const { roleRegistry } = await getReadContracts(provider);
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
  };

  if (preferredProvider) {
    try {
      return await tryLoad(preferredProvider);
    } catch {
      // Fall back to default read RPC provider
    }
  }

  return tryLoad();
}

function emptyProfile(address: string): OnChainParticipantProfile {
  return {
    wallet: address,
    role: "None",
    status: "None",
    name: "",
    licenseNo: "",
    location: "",
    isAdmin: false,
    isApproved: false,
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

export const useWalletStore = create<WalletState>((set, get) => {
  async function syncInjectedSession(
    mmProvider: Eip1193Provider,
    promptConnect: boolean,
  ): Promise<OnChainParticipantProfile | null> {
    const accounts = (await mmProvider.request({
      method: promptConnect ? "eth_requestAccounts" : "eth_accounts",
    })) as string[];

    if (!accounts || accounts.length === 0) {
      if (promptConnect) {
        throw new Error("No MetaMask accounts were authorized.");
      }
      return null;
    }

    const browserProvider = new ethers.BrowserProvider(mmProvider as any);
    const signer = await browserProvider.getSigner(accounts[0]);
    const address = await signer.getAddress();
    const chainHex = (await mmProvider.request({ method: "eth_chainId" })) as string;
    const chainId = Number.parseInt(chainHex, 16);
    const isWrongNetwork = chainId !== EXPECTED_CHAIN_ID;

    let profile: OnChainParticipantProfile | null = null;
    let profileWarning: string | null = null;
    if (!isWrongNetwork) {
      try {
        profile = await fetchOnChainProfile(address, browserProvider);
      } catch {
        // Keep wallet connected even if contracts aren't reachable on the current RPC yet
        profile = emptyProfile(address);
        profileWarning =
          "Wallet connected, but could not read RoleRegistry on-chain. Make sure the blockchain node is running and contracts are deployed on this network.";
      }
    }

    localStorage.setItem("pharmachain-wallet-mode", "metamask");
    localStorage.removeItem("pharmachain-local-address");

    detachProviderListeners();
    activeInjectedProvider = mmProvider;
    accountsChangedHandler = (nextAccounts: string[]) => {
      if (!nextAccounts || nextAccounts.length === 0) {
        get().disconnect();
      } else {
        void syncInjectedSession(mmProvider, false).catch(() => {});
      }
    };
    chainChangedHandler = () => {
      void syncInjectedSession(mmProvider, false).catch(() => {});
    };
    mmProvider.on?.("accountsChanged", accountsChangedHandler);
    mmProvider.on?.("chainChanged", chainChangedHandler);

    set({
      address,
      chainId,
      mode: "metamask",
      signer,
      profile,
      isWrongNetwork,
      connecting: false,
      error: profileWarning,
    });
    return profile;
  }

  return {
    address: null,
    chainId: null,
    mode: null,
    signer: null,
    profile: null,
    connecting: false,
    error: null,
    isWrongNetwork: false,

    connectMetaMask: async () => {
      set({ connecting: true, error: null });
      try {
        const mmProvider = await findMetaMaskProvider();
        if (!mmProvider) {
          const msg =
            "MetaMask was not detected in this tab. Make sure the MetaMask Chrome extension is enabled (and allowed on this site), refresh the page, or use a local Hardhat demo signer.";
          set({ connecting: false, error: msg });
          throw new Error(msg);
        }

        return await syncInjectedSession(mmProvider, true);
      } catch (err) {
        const message = formatMetaMaskError(err);
        set({ connecting: false, error: message });
        throw new Error(message);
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
        const profile = isWrongNetwork ? null : await fetchOnChainProfile(address, browserProvider);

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
        const profile = await fetchOnChainProfile(address, rpcProvider);

        detachProviderListeners();
        activeInjectedProvider = null;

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
        const message =
          err instanceof Error ? err.message : "Failed to connect local Hardhat signer";
        set({ connecting: false, error: message });
        throw err;
      }
    },

    switchNetwork: async () => {
      const mmProvider = activeInjectedProvider || (await findMetaMaskProvider());
      if (!mmProvider) {
        set({ error: "MetaMask provider not found." });
        return;
      }
      const hexChainId = `0x${EXPECTED_CHAIN_ID.toString(16)}`;
      try {
        await mmProvider.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: hexChainId }],
        });
      } catch (err: any) {
        const code = extractProviderErrorCode(err);
        if (code === 4902 || String(err?.message || "").includes("4902")) {
          try {
            await mmProvider.request({
              method: "wallet_addEthereumChain",
              params: [
                {
                  chainId: hexChainId,
                  chainName:
                    EXPECTED_CHAIN_ID === 31337 ? "Hardhat Localhost (31337)" : "Sepolia Testnet",
                  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
                  rpcUrls: [RPC_URL],
                },
              ],
            });
          } catch (addErr) {
            set({ error: formatMetaMaskError(addErr) });
            return;
          }
        } else {
          set({ error: formatMetaMaskError(err) });
          return;
        }
      }

      try {
        await syncInjectedSession(mmProvider, false);
      } catch (err) {
        set({ error: formatMetaMaskError(err) });
      }
    },

    refreshProfile: async () => {
      const { address, isWrongNetwork } = get();
      if (!address || isWrongNetwork) return null;
      try {
        const preferred =
          activeInjectedProvider
            ? new ethers.BrowserProvider(activeInjectedProvider as any)
            : undefined;
        const profile = await fetchOnChainProfile(address, preferred);
        set({ profile });
        return profile;
      } catch {
        return null;
      }
    },

    disconnect: () => {
      detachProviderListeners();
      activeInjectedProvider = null;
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
        } else if (mode === "metamask") {
          const mmProvider = await findMetaMaskProvider();
          if (mmProvider) {
            await syncInjectedSession(mmProvider, false);
          }
        }
      } catch {
        // ignore silent restore failures
      }
    },
  };
});
