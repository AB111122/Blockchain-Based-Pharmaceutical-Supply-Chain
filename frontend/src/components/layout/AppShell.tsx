import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileSearch,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PackagePlus,
  Pill,
  PlayCircle,
  QrCode,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Truck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useThemeStore } from "@/store/useThemeStore";
import { useWalletStore } from "@/store/useWalletStore";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { EXPECTED_CHAIN_ID } from "@/lib/blockchain";
import { cn, truncateHash } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const ROLE_NAV: Record<string, { section: string; items: NavItem[] }> = {
  Admin: {
    section: "Regulator / Admin",
    items: [
      { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/admin/participants", label: "Participants", icon: Users },
      { to: "/admin/batches", label: "Batch Monitor", icon: Package },
      { to: "/admin/alerts", label: "Alerts Center", icon: ShieldAlert },
      { to: "/admin/audit", label: "Audit & Reports", icon: FileSearch },
    ],
  },
  Manufacturer: {
    section: "Manufacturer",
    items: [
      { to: "/manufacturer", label: "My Batches", icon: Package, end: true },
      { to: "/manufacturer/drugs", label: "Drug Catalog", icon: FlaskConical },
      { to: "/manufacturer/create-batch", label: "Create Batch", icon: PackagePlus },
      { to: "/manufacturer/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  Distributor: {
    section: "Distributor Logistics",
    items: [
      { to: "/logistics", label: "Incoming Shipments", icon: Truck, end: true },
      { to: "/logistics/inventory", label: "Inventory", icon: Package },
      { to: "/logistics/tracking", label: "Cold-Chain Tracking", icon: Activity },
      { to: "/logistics/transfers", label: "Outgoing Transfers", icon: Send },
    ],
  },
  Wholesaler: {
    section: "Wholesaler Hub",
    items: [
      { to: "/logistics", label: "Incoming Shipments", icon: Truck, end: true },
      { to: "/logistics/inventory", label: "Inventory", icon: Package },
      { to: "/logistics/tracking", label: "Cold-Chain Tracking", icon: Activity },
      { to: "/logistics/transfers", label: "Outgoing Transfers", icon: Send },
    ],
  },
  Pharmacy: {
    section: "Pharmacy / Hospital",
    items: [
      { to: "/pharmacy", label: "Receive Stock", icon: ClipboardCheck, end: true },
      { to: "/pharmacy/inventory", label: "Inventory & Dispense", icon: Pill },
      { to: "/pharmacy/recalls", label: "Recall Notices", icon: ShieldAlert },
    ],
  },
};

const PUBLIC_NAV: NavItem[] = [
  { to: "/", label: "Home", icon: ShieldCheck, end: true },
  { to: "/verify", label: "Verify Medicine", icon: QrCode },
  { to: "/demo", label: "Live Demo Studio", icon: PlayCircle },
  { to: "/connect", label: "Wallet & Roles", icon: Wallet },
];

export function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useThemeStore();
  const { address, chainId, profile, isWrongNetwork, switchNetwork, disconnect } = useWalletStore();
  const { wsConnected, unreadCount, ipfsDevMode } = useRealtimeStore();
  const location = useLocation();

  const roleNav = profile?.role && ROLE_NAV[profile.role] ? ROLE_NAV[profile.role] : null;
  const segments = location.pathname.split("/").filter(Boolean);

  const renderNavContent = (compact = false) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border/70 px-4">
        <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          {!compact && (
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-foreground">
                PharmaChain
              </p>
              <p className="truncate text-[11px] text-muted-foreground">On-Chain Provenance</p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {roleNav && (
          <div>
            {!compact && (
              <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {roleNav.section}
              </p>
            )}
            <div className="space-y-1">
              {roleNav.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        <div>
          {!compact && (
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Public & Tools
            </p>
          )}
          <div className="space-y-1">
            {PUBLIC_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!compact && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        </div>

        <div>
          {!compact && (
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Account
            </p>
          )}
          <div className="space-y-1">
            <NavLink
              to="/notifications"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )
              }
            >
              <span className="flex items-center gap-3">
                <Bell className="h-4 w-4 shrink-0" />
                {!compact && <span>Notifications</span>}
              </span>
              {!compact && unreadCount > 0 && (
                <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
            <NavLink
              to="/settings"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )
              }
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!compact && <span>Profile & Settings</span>}
            </NavLink>
          </div>
        </div>
      </nav>

      {!compact && (
        <div className="border-t border-border/70 p-3 text-xs text-muted-foreground">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  wsConnected ? "bg-success" : "bg-warning",
                )}
              />
              {wsConnected ? "Live Indexer WS" : "RPC Polling Mode"}
            </span>
            <span className="font-mono">Chain {chainId || EXPECTED_CHAIN_ID}</span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="surface-gradient flex min-h-screen text-foreground">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-border/70 bg-card/75 backdrop-blur-md transition-all duration-200 lg:block",
          sidebarCollapsed ? "w-[72px]" : "w-64",
        )}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 bg-card shadow-xl">{renderNavContent(false)}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Visible DEV MODE IPFS Banner */}
        {ipfsDevMode && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-2 border-b border-warning/30 bg-warning/15 px-4 py-1.5 text-xs font-medium text-amber-950 dark:text-amber-200"
          >
            <Database className="h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>IPFS DEV MODE ACTIVE:</strong> Using local content-hash store because{" "}
              <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-[11px]">PINATA_JWT</code>{" "}
              is not configured. Content hashes (CIDs) are still anchored on-chain.
            </span>
          </div>
        )}

        {/* Wrong Network Guard */}
        {isWrongNetwork && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-danger/30 bg-danger/15 px-4 py-2 text-xs font-medium text-red-900 dark:text-red-200"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Wrong network detected (Chain {chainId}). PharmaChain requires Chain{" "}
              {EXPECTED_CHAIN_ID} ({EXPECTED_CHAIN_ID === 31337 ? "Hardhat Localhost" : "Sepolia"}).
            </span>
            <Button size="sm" variant="danger" onClick={() => void switchNetwork()}>
              Switch Network
            </Button>
          </div>
        )}

        {/* Sticky Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/70 bg-card/80 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden rounded-lg p-2 text-muted-foreground hover:bg-muted lg:inline-flex"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              <Link to="/" className="hover:text-foreground">
                PharmaChain
              </Link>
              {segments.map((seg, idx) => (
                <span key={`${seg}-${idx}`} className="inline-flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 opacity-50" />
                  <span className="capitalize font-medium text-foreground">
                    {seg.replace(/-/g, " ")}
                  </span>
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {address ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/connect"
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-background/80 px-3 py-1.5 text-xs font-medium hover:border-primary/40"
                >
                  <span className="h-2 w-2 rounded-full bg-success" />
                  <span className="hidden font-semibold text-primary sm:inline">
                    {profile?.role && profile.role !== "None" ? profile.role : "Unregistered"}
                  </span>
                  <span className="font-mono text-foreground">{truncateHash(address, 6, 4)}</span>
                </Link>
                <button
                  type="button"
                  onClick={disconnect}
                  aria-label="Disconnect wallet"
                  className="rounded-xl p-2 text-muted-foreground hover:bg-danger/10 hover:text-danger"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link to="/connect">
                <Button size="sm">
                  <Wallet className="h-4 w-4" />
                  Connect Wallet
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
