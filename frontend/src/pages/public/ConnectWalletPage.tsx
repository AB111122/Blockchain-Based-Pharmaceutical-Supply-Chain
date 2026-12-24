import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Factory,
  Link2,
  ShieldCheck,
  Truck,
  UserPlus,
  Wallet,
  Warehouse,
} from "lucide-react";
import { api } from "@/lib/api";
import { EXPECTED_CHAIN_ID, getWriteContracts, ROLE_ENUM } from "@/lib/blockchain";
import { findMetaMaskProvider, getAvailableMetaMaskProvider } from "@/lib/metamask";
import { getDashboardRouteForRole, useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { Button, Card, Input, Label, Select } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

const ROLE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Admin: ShieldCheck,
  Manufacturer: Factory,
  Distributor: Truck,
  Wholesaler: Warehouse,
  Pharmacy: Building2,
};

export function ConnectWalletPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    address,
    chainId,
    profile,
    signer,
    connecting,
    error,
    isWrongNetwork,
    connectMetaMask,
    connectWalletConnect,
    connectLocalDemoAccount,
    switchNetwork,
    refreshProfile,
  } = useWalletStore();
  const { executeTx, addToast } = useTxStore();
  const [metaMaskDetected, setMetaMaskDetected] = useState<boolean>(() =>
    Boolean(getAvailableMetaMaskProvider()),
  );

  useEffect(() => {
    let active = true;
    void findMetaMaskProvider().then((provider) => {
      if (active) setMetaMaskDetected(Boolean(provider));
    });
    return () => {
      active = false;
    };
  }, []);

  const {
    data: demoConfig,
    isLoading: loadingDemoConfig,
    isError: demoConfigError,
    refetch: refetchDemoConfig,
  } = useQuery({
    queryKey: ["demo-config"],
    queryFn: api.getDemoConfig,
  });

  const [regForm, setRegForm] = useState({
    name: "",
    licenseNo: "",
    role: "Pharmacy",
    location: "",
  });

  const handleMetaMask = async () => {
    try {
      const p = await connectMetaMask();
      const state = useWalletStore.getState();
      if (state.isWrongNetwork) {
        addToast({
          type: "warning",
          title: "MetaMask Connected — Wrong Network",
          description: `MetaMask is on Chain ${state.chainId}. Click "Switch Network" to switch to Chain ${EXPECTED_CHAIN_ID}.`,
        });
        return;
      }
      addToast({
        type: "success",
        title: "MetaMask Connected",
        description:
          p && p.role !== "None"
            ? `Signed in as ${p.name} (${p.role})`
            : "Wallet connected. Submit registration below if you need a supply-chain role.",
      });
      if (p && p.role !== "None") {
        navigate(getDashboardRouteForRole(p.role));
      }
    } catch (err) {
      addToast({
        type: "error",
        title: "MetaMask Connection",
        description: err instanceof Error ? err.message : "Failed to connect",
      });
    }
  };

  const handleWalletConnect = async () => {
    try {
      const p = await connectWalletConnect();
      if (p && p.role !== "None") {
        navigate(getDashboardRouteForRole(p.role));
      }
    } catch (err) {
      addToast({
        type: "warning",
        title: "WalletConnect",
        description: err instanceof Error ? err.message : "WalletConnect unavailable",
      });
    }
  };

  const handleLocalRole = async (walletAddress: string) => {
    try {
      const p = await connectLocalDemoAccount(walletAddress);
      addToast({
        type: "success",
        title: "Connected to Hardhat Signer",
        description: p?.name ? `Signed in as ${p.name} (${p.role})` : "Connected unregistered demo wallet",
      });
      if (p && p.role !== "None") {
        navigate(getDashboardRouteForRole(p.role));
      }
    } catch (err) {
      addToast({
        type: "error",
        title: "Local Signer Error",
        description: err instanceof Error ? err.message : "Could not connect local RPC signer",
      });
    }
  };

  const handleRequestRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer) return;
    const roleVal = ROLE_ENUM[regForm.role as keyof typeof ROLE_ENUM];

    const res = await executeTx(
      "Submit On-Chain Registration Request",
      async () => {
        const { roleRegistry } = await getWriteContracts(signer);
        return roleRegistry.requestRegistration(
          regForm.name.trim(),
          regForm.licenseNo.trim(),
          roleVal,
          regForm.location.trim(),
        );
      },
      {
        successMessage:
          "Registration request recorded on RoleRegistry. Awaiting Regulator approval.",
      },
    );

    if (res) {
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ["participants"] });
      setRegForm({ name: "", licenseNo: "", role: "Pharmacy", location: "" });
    }
  };

  const demoAccountsList = demoConfig?.demoAccounts
    ? Object.entries(demoConfig.demoAccounts)
        .filter(([k, v]) => v && k !== "sensor")
        .map(([key, val]: [string, any]) => ({ key, ...val }))
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Connect Wallet & Role Access
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Connect via MetaMask or WalletConnect. Your role is detected directly from the on-chain{" "}
          <code className="font-mono text-xs">RoleRegistry</code> smart contract.
        </p>
      </div>

      {/* Connected Status Banner */}
      {address && (
        <Card
          className={
            isWrongNetwork
              ? "border-danger/40 bg-danger/10"
              : "border-primary/30 bg-primary/5"
          }
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {isWrongNetwork ? (
                  <AlertTriangle className="h-5 w-5 text-danger" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-success" />
                )}
                <span className="font-bold text-foreground">
                  {profile?.name || "Connected Wallet"}
                </span>
                {isWrongNetwork ? (
                  <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger">
                    Wrong Network (Chain {chainId})
                  </span>
                ) : (
                  <>
                    <StatusBadge
                      status={!profile || profile.status === "None" ? "Unregistered" : profile.status}
                    />
                    {profile && profile.role !== "None" && (
                      <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        {profile.role}
                      </span>
                    )}
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <BlockchainProofChip hash={address} type="address" label="Wallet" />
                {profile?.licenseNo && (
                  <span className="text-xs text-muted-foreground">
                    License: <strong>{profile.licenseNo}</strong> • {profile.location}
                  </span>
                )}
              </div>
            </div>

            {isWrongNetwork ? (
              <Button variant="danger" onClick={() => void switchNetwork()}>
                Switch to Chain {EXPECTED_CHAIN_ID}
              </Button>
            ) : (
              profile &&
              profile.role !== "None" && (
                <Button onClick={() => navigate(getDashboardRouteForRole(profile.role))}>
                  Go to {profile.role} Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )
            )}
          </div>
        </Card>
      )}

      {/* Primary Web3 Wallet Options */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <Wallet className="h-6 w-6" />
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  metaMaskDetected
                    ? "bg-success/15 text-success"
                    : "bg-warning/15 text-amber-700 dark:text-amber-300"
                }`}
              >
                {metaMaskDetected ? "Extension Detected" : "Extension Not Detected"}
              </span>
            </div>
            <h2 className="text-lg font-bold text-foreground">MetaMask (EIP-1193 / EIP-6963)</h2>
            <p className="text-sm text-muted-foreground">
              Connect your browser wallet to Localhost 8545 (Chain 31337) or Sepolia testnet to sign
              real supply-chain transactions.
            </p>
          </div>
          <Button onClick={handleMetaMask} disabled={connecting} className="w-full">
            {connecting ? "Connecting MetaMask…" : "Connect MetaMask"}
          </Button>
        </Card>

        <Card className="flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary">
              <Link2 className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-foreground">WalletConnect v2</h2>
            <p className="text-sm text-muted-foreground">
              Pair mobile and institutional custody wallets via WalletConnect QR session (requires{" "}
              <code className="font-mono text-xs">VITE_WALLETCONNECT_PROJECT_ID</code>).
            </p>
          </div>
          <Button variant="outline" onClick={handleWalletConnect} disabled={connecting} className="w-full">
            Connect via WalletConnect
          </Button>
        </Card>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Self-service On-Chain Registration Form for Unregistered / Rejected Wallets */}
      {address && profile && (profile.status === "None" || profile.status === "Rejected") && (
        <Card className="space-y-4 border-primary/30">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Request On-Chain Participant Registration
              </h2>
              <p className="text-xs text-muted-foreground">
                Your wallet is not yet approved. Submit your organization credentials to{" "}
                <code className="font-mono">RoleRegistry.requestRegistration()</code> for regulator review.
              </p>
            </div>
          </div>

          <form onSubmit={handleRequestRegistration} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">Organization Name</Label>
              <Input
                id="reg-name"
                value={regForm.name}
                onChange={(e) => setRegForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="e.g. Pacific Coast Pharmacy"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-license">Regulatory License Number</Label>
              <Input
                id="reg-license"
                value={regForm.licenseNo}
                onChange={(e) => setRegForm((s) => ({ ...s, licenseNo: e.target.value }))}
                placeholder="e.g. PHM-CA-2026-412"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-role">Supply-Chain Role</Label>
              <Select
                id="reg-role"
                value={regForm.role}
                onChange={(e) => setRegForm((s) => ({ ...s, role: e.target.value }))}
              >
                <option value="Manufacturer">Manufacturer</option>
                <option value="Distributor">Distributor</option>
                <option value="Wholesaler">Wholesaler</option>
                <option value="Pharmacy">Pharmacy / Hospital</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-location">Facility Location</Label>
              <Input
                id="reg-location"
                value={regForm.location}
                onChange={(e) => setRegForm((s) => ({ ...s, location: e.target.value }))}
                placeholder="e.g. Seattle, WA, USA"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Submit Registration On-Chain</Button>
            </div>
          </form>
        </Card>
      )}

      {address && profile?.status === "Pending" && (
        <Card className="border-warning/40 bg-warning/10">
          <h3 className="font-bold text-foreground">Registration Request Pending Approval</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Your organization (<strong>{profile.name}</strong> — {profile.licenseNo}) is queued in{" "}
            <code className="font-mono text-xs">RoleRegistry</code>. Switch to the Regulator / Admin
            account to approve this wallet.
          </p>
        </Card>
      )}

      {/* Local Hardhat Pre-Funded Role Signers (Real RPC Transactions) */}
      {loadingDemoConfig ? (
        <LoadingState rows={2} />
      ) : demoConfigError ? (
        <ErrorState
          title="Local Signer Config Unavailable"
          message="Could not fetch deployed local Hardhat demo accounts from the backend API."
          onRetry={() => void refetchDemoConfig()}
        />
      ) : demoAccountsList.length > 0 && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Local Hardhat Node — Instant Role Signers (Chain 31337)
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Sign real transactions directly via the local Hardhat JSON-RPC node across all 6 pre-funded
              actor accounts without manually importing private keys into MetaMask.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {demoAccountsList.map((acc) => {
              const Icon = ROLE_ICONS[acc.role] || Wallet;
              const isCurrent = address?.toLowerCase() === acc.address.toLowerCase();
              return (
                <button
                  key={acc.address}
                  type="button"
                  onClick={() => void handleLocalRole(acc.address)}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all hover:border-primary/50 hover:bg-primary/5 ${
                    isCurrent ? "border-primary bg-primary/10" : "border-border bg-background/70"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                      <Icon className="h-4 w-4" />
                      {acc.role}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-foreground">{acc.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {acc.address.slice(0, 14)}…{acc.address.slice(-8)}
                  </p>
                </button>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
