import { Link } from "react-router-dom";
import { AlertTriangle, Lock, ShieldAlert, Wallet } from "lucide-react";
import { getDashboardRouteForRole, useWalletStore } from "@/store/useWalletStore";
import { Button, Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { LoadingState } from "@/components/common/StateViews";

export type AllowedRole = "Admin" | "Manufacturer" | "Distributor" | "Wholesaler" | "Pharmacy";

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: AllowedRole[];
  children: React.ReactNode;
}) {
  const { address, profile, connecting, isWrongNetwork, switchNetwork } = useWalletStore();

  if (connecting) {
    return <LoadingState rows={3} />;
  }

  if (!address) {
    return (
      <Card className="mx-auto max-w-xl space-y-4 py-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/12 text-primary">
          <Lock className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-foreground">Wallet Connection Required</h2>
          <p className="text-sm text-muted-foreground">
            This portal requires an approved{" "}
            <strong className="text-foreground">{allowedRoles.join(" or ")}</strong> wallet
            registered on <code className="font-mono text-xs">RoleRegistry</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to="/connect">
            <Button>
              <Wallet className="h-4 w-4" />
              Connect Wallet
            </Button>
          </Link>
          <Link to="/verify">
            <Button variant="outline">Public Medicine Verification</Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (isWrongNetwork) {
    return (
      <Card className="mx-auto max-w-xl space-y-4 border-danger/30 bg-danger/5 py-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/15 text-danger">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-foreground">Wrong Blockchain Network</h2>
          <p className="text-sm text-muted-foreground">
            Switch your wallet to the configured PharmaChain network before accessing role-gated
            operations.
          </p>
        </div>
        <div className="pt-2">
          <Button variant="danger" onClick={() => void switchNetwork()}>
            Switch Network
          </Button>
        </div>
      </Card>
    );
  }

  const currentRole = profile?.role || "None";
  const isAllowed = allowedRoles.includes(currentRole as AllowedRole);

  if (!isAllowed) {
    const ownDashboard = getDashboardRouteForRole(currentRole);
    return (
      <Card className="mx-auto max-w-xl space-y-4 border-warning/35 bg-warning/5 py-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-warning/15 text-warning">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-foreground">Role Access Restricted</h2>
          <p className="text-sm text-muted-foreground">
            This route is restricted to{" "}
            <strong className="text-foreground">{allowedRoles.join(" / ")}</strong> accounts. Your
            connected wallet currently has role{" "}
            <strong className="text-foreground">{currentRole}</strong>.
          </p>
          {profile && (
            <div className="flex justify-center pt-1">
              <StatusBadge status={profile.status === "None" ? "Unregistered" : profile.status} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {currentRole !== "None" && (
            <Link to={ownDashboard}>
              <Button>Go to {currentRole} Dashboard</Button>
            </Link>
          )}
          <Link to="/connect">
            <Button variant="outline">
              <Wallet className="h-4 w-4" />
              Switch Role / Request Access
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
