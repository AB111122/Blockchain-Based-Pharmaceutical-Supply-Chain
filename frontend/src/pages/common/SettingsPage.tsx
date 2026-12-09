import { useQuery } from "@tanstack/react-query";
import { Moon, Network, ShieldCheck, Sun, Wallet } from "lucide-react";
import { api } from "@/lib/api";
import { EXPECTED_CHAIN_ID, RPC_URL } from "@/lib/blockchain";
import { useThemeStore } from "@/store/useThemeStore";
import { useWalletStore } from "@/store/useWalletStore";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { Button, Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function SettingsPage() {
  const { theme, setTheme } = useThemeStore();
  const { address, chainId, mode, profile, disconnect, switchNetwork } = useWalletStore();
  const { wsConnected, ipfsDevMode, ipfsLabel } = useRealtimeStore();

  const {
    data: cfg,
    isLoading: loadingCfg,
    isError: cfgError,
    refetch: refetchCfg,
  } = useQuery({
    queryKey: ["demo-config"],
    queryFn: api.getDemoConfig,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Profile & System Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect your on-chain stakeholder identity, network connection, IPFS storage mode, and
          appearance preferences.
        </p>
      </div>

      {/* Wallet & Identity */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-foreground">Connected Identity</h2>
          </div>
          {address && (
            <Button size="sm" variant="outline" onClick={disconnect}>
              Disconnect
            </Button>
          )}
        </div>

        {address ? (
          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Organization</p>
              <p className="font-semibold text-foreground">{profile?.name || "Unregistered Wallet"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Role & Approval</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-semibold text-primary">{profile?.role || "None"}</span>
                <StatusBadge status={profile?.status || "None"} />
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">License & Location</p>
              <p className="text-foreground">
                {profile?.licenseNo || "—"} • {profile?.location || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Wallet Address ({mode})</p>
              <div className="mt-1">
                <BlockchainProofChip hash={address} type="address" />
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No wallet connected. Connect MetaMask, WalletConnect, or a local Hardhat signer from the
            Wallet & Roles page.
          </p>
        )}
      </Card>

      {/* Appearance */}
      <Card className="space-y-4">
        <h2 className="text-base font-bold text-foreground">Appearance & Theme</h2>
        <div className="flex flex-wrap gap-3">
          <Button
            variant={theme === "light" ? "default" : "outline"}
            onClick={() => setTheme("light")}
          >
            <Sun className="h-4 w-4" /> Light Theme
          </Button>
          <Button
            variant={theme === "dark" ? "default" : "outline"}
            onClick={() => setTheme("dark")}
          >
            <Moon className="h-4 w-4" /> Dark Theme
          </Button>
        </div>
      </Card>

      {/* Network & Infrastructure */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Network className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-foreground">Network & Storage Status</h2>
          </div>
          {chainId && chainId !== EXPECTED_CHAIN_ID && (
            <Button size="sm" variant="danger" onClick={() => void switchNetwork()}>
              Switch to Chain {EXPECTED_CHAIN_ID}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-background/60 p-3">
            <p className="text-xs text-muted-foreground">Expected Chain / RPC</p>
            <p className="font-mono text-xs font-semibold text-foreground">
              Chain {EXPECTED_CHAIN_ID} — {RPC_URL}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-3">
            <p className="text-xs text-muted-foreground">Realtime Indexer WebSocket</p>
            <p className="font-semibold text-foreground">
              {wsConnected ? "Connected (Live Push Active)" : "Reconnecting / RPC Polling"}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-3 sm:col-span-2">
            <p className="text-xs text-muted-foreground">IPFS Storage Mode</p>
            <p className={`text-xs font-semibold ${ipfsDevMode ? "text-warning" : "text-success"}`}>
              {ipfsLabel || (ipfsDevMode ? "DEV MODE Local Content-Hash Store" : "Pinata IPFS")}
            </p>
          </div>
        </div>

        {loadingCfg ? (
          <LoadingState rows={2} />
        ) : cfgError ? (
          <ErrorState
            title="Contract Deployment Config Unavailable"
            message="Could not fetch active contract addresses from the backend."
            onRetry={() => void refetchCfg()}
          />
        ) : cfg?.contracts && (
          <div className="space-y-2 border-t border-border/70 pt-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Active Smart Contracts
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.entries(cfg.contracts).map(([name, addr]) => (
                <div
                  key={name}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <span className="font-semibold">{name}</span>
                  <BlockchainProofChip hash={String(addr)} type="address" />
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
