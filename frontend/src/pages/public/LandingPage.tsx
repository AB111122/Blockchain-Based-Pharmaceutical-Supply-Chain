import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Factory,
  PlayCircle,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Truck,
  UserCheck,
  Wallet,
  Warehouse,
} from "lucide-react";
import { api } from "@/lib/api";
import { Button, Card, Skeleton } from "@/components/ui/primitives";
import { AnimatedCounter, ErrorState } from "@/components/common/StateViews";

const JOURNEY_STEPS = [
  {
    step: "01",
    title: "Mint & Certify",
    desc: "Licensed manufacturers register formulations, upload GMP Certificates of Analysis to IPFS, and mint ERC-721 batch tokens with unit Merkle roots.",
    icon: Factory,
  },
  {
    step: "02",
    title: "Two-Step Custody",
    desc: "Every handoff from Manufacturer → Distributor → Wholesaler → Pharmacy requires an on-chain two-step cryptographic handshake.",
    icon: Truck,
  },
  {
    step: "03",
    title: "Cold-Chain Telemetry",
    desc: "Authorized handlers and IoT sensors anchor temperature & GPS checkpoints on-chain. Excursions auto-flag the batch and halt dispensing.",
    icon: Thermometer,
  },
  {
    step: "04",
    title: "Zero-Wallet QR Verify",
    desc: "Patients and pharmacists scan a QR code to verify authenticity, expiry, cold-chain compliance, and unit dispense status in seconds.",
    icon: QrCode,
  },
];

const ACTOR_CARDS = [
  {
    role: "Regulator / Admin",
    desc: "Approve or revoke licenses, monitor global cold-chain compliance, issue instant Class I recalls, and export immutable audit trails.",
    icon: ShieldCheck,
  },
  {
    role: "Manufacturer",
    desc: "Register approved drugs, mint serialized ERC-721 batches with Merkle proofs, upload CoAs, and print single or bulk QR labels.",
    icon: Factory,
  },
  {
    role: "Distributor & Wholesaler",
    desc: "Inspect incoming shipments, accept or reject custody, stream real-time IoT temperature checkpoints, and dispatch downstream.",
    icon: Warehouse,
  },
  {
    role: "Pharmacy & Hospital",
    desc: "Verify incoming stock against the chain before accepting, dispense Merkle-verified individual units, and acknowledge recalls.",
    icon: Building2,
  },
  {
    role: "Patient / Consumer",
    desc: "No wallet or login needed. Scan any package QR code to confirm authenticity, view full transit history, and detect counterfeits.",
    icon: UserCheck,
  },
];

const SUPPLY_CHAIN_NODES = [
  { label: "Manufacturer", sub: "ERC-721 Mint", icon: Factory },
  { label: "Distributor", sub: "IoT 2–8°C", icon: Truck },
  { label: "Wholesaler", sub: "2-Step Custody", icon: Warehouse },
  { label: "Pharmacy", sub: "Merkle Dispense", icon: Building2 },
  { label: "Patient", sub: "Instant QR Verify", icon: ShieldCheck },
];

export function LandingPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["overview"],
    queryFn: api.getOverview,
  });

  const kpis = data?.kpis || {
    totalBatches: 0,
    verifiedScans: 0,
    activeParticipants: 0,
    recalls: 0,
  };

  return (
    <div className="space-y-14 pb-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-border/80 bg-card/85 p-8 shadow-glass backdrop-blur-md lg:p-12">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:leading-[1.1]">
              Tamper-Proof Provenance for Every Medicine Batch
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              PharmaChain anchors pharmaceutical manufacturing, cold-chain telemetry, regulatory
              recalls, and unit-level dispensing on Ethereum — empowering anyone to verify
              authenticity instantly via QR code without a wallet.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/verify">
                <Button size="lg">
                  <QrCode className="h-5 w-5" />
                  Verify Medicine
                </Button>
              </Link>
              <Link to="/connect">
                <Button size="lg" variant="outline">
                  <Wallet className="h-5 w-5" />
                  Connect Wallet
                </Button>
              </Link>
              <Link to="/demo">
                <Button size="lg" variant="secondary">
                  <PlayCircle className="h-5 w-5" />
                  Run Live Demo
                </Button>
              </Link>
            </div>
          </div>

          {/* Animated Supply-Chain Flow Visual */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border/80 bg-background/80 p-5">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Verified On-Chain Custody Flow
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Chain {data?.indexer?.chainId || 31337}
                </span>
              </div>

              <div className="space-y-3">
                {SUPPLY_CHAIN_NODES.map((node, idx) => {
                  const Icon = node.icon;
                  return (
                    <motion.div
                      key={node.label}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.1, duration: 0.4 }}
                      className="flex items-center gap-3.5 rounded-xl border border-border/70 bg-card/90 p-3"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">{node.label}</p>
                        <p className="text-xs text-muted-foreground">{node.sub}</p>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-primary">
                        0{idx + 1}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live On-Chain Stats */}
      <section aria-label="Live blockchain metrics">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Loading blockchain metrics">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="space-y-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-36" />
              </Card>
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Live Indexer Temporarily Unreachable"
            message="Start the local Hardhat node and backend indexer to stream real-time blockchain statistics."
            onRetry={() => void refetch()}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold uppercase tracking-wider">Total Batches Minted</span>
                <Factory className="h-4 w-4 text-primary" />
              </div>
              <p className="text-3xl font-extrabold tracking-tight text-foreground">
                <AnimatedCounter value={kpis.totalBatches} />
              </p>
              <p className="text-xs text-muted-foreground">ERC-721 tokens anchored on-chain</p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold uppercase tracking-wider">Verified Scans</span>
                <QrCode className="h-4 w-4 text-success" />
              </div>
              <p className="text-3xl font-extrabold tracking-tight text-foreground">
                <AnimatedCounter value={kpis.verifiedScans} />
              </p>
              <p className="text-xs text-muted-foreground">Consumer & pharmacy QR checks</p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold uppercase tracking-wider">Active Participants</span>
                <UserCheck className="h-4 w-4 text-primary" />
              </div>
              <p className="text-3xl font-extrabold tracking-tight text-foreground">
                <AnimatedCounter value={kpis.activeParticipants} />
              </p>
              <p className="text-xs text-muted-foreground">Regulator-approved organizations</p>
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold uppercase tracking-wider">Active Recalls</span>
                <ShieldAlert className="h-4 w-4 text-danger" />
              </div>
              <p className="text-3xl font-extrabold tracking-tight text-foreground">
                <AnimatedCounter value={kpis.recalls} />
              </p>
              <p className="text-xs text-muted-foreground">Locked & broadcasted across network</p>
            </Card>
          </div>
        )}
      </section>

      {/* 4-Step How It Works */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">How PharmaChain Works</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Four cryptographically enforced stages eliminate counterfeit injection and cold-chain blind spots.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {JOURNEY_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.step} className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-muted-foreground">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Role Cards */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Purpose-Built Portals for Every Stakeholder
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Role-gated smart contracts map each wallet directly to its operational dashboard.
            </p>
          </div>
          <Link to="/connect">
            <Button variant="outline" size="sm">
              Launch Portal <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ACTOR_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.role} className="space-y-3 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-bold text-foreground">{card.role}</h3>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{card.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
