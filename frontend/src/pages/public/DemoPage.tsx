import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  ThermometerSnowflake,
} from "lucide-react";
import { api } from "@/lib/api";
import { useRealtimeStore } from "@/store/useRealtimeStore";
import { useTxStore } from "@/store/useTxStore";
import { Button, Card } from "@/components/ui/primitives";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function DemoPage() {
  const queryClient = useQueryClient();
  const { demoProgress, clearDemoProgress } = useRealtimeStore();
  const { addToast } = useTxStore();
  const [running, setRunning] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ scenario: string; batchId?: number; steps: any[] } | null>(
    null,
  );

  const { data: cfg, isLoading, isError, refetch } = useQuery({
    queryKey: ["demo-config"],
    queryFn: api.getDemoConfig,
  });

  const runScenario = async (
    key: string,
    label: string,
    fn: () => Promise<any>,
  ) => {
    setRunning(key);
    clearDemoProgress();
    setLastResult(null);
    try {
      const res = await fn();
      setLastResult({
        scenario: label,
        batchId: res.batchId ?? res.fakeBatchId,
        steps: res.steps || [],
      });
      await queryClient.invalidateQueries();
      addToast({
        type: "success",
        title: `${label} Complete`,
        description: res.batchId
          ? `Executed real transactions for Batch #${res.batchId}`
          : "Executed real on-chain verification check",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: `${label} Failed`,
        description: err instanceof Error ? err.message : "Demo execution failed",
      });
    } finally {
      setRunning(null);
    }
  };

  if (isLoading) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Could not load deployment config for Demo Mode." onRetry={() => void refetch()} />;

  const displayedSteps = lastResult?.steps?.length ? lastResult.steps : demoProgress;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Live Blockchain Demo Studio
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every button below executes <strong>real on-chain transactions</strong> on the Hardhat
            node (Chain {cfg?.chainId}) and streams live confirmation hashes via WebSocket.
          </p>
        </div>
        <Link to="/verify">
          <Button variant="outline" size="sm">
            Open Public Verify Portal <ArrowUpRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      {/* 4 Interactive Real-Transaction Demo Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="flex flex-col justify-between space-y-4 border-primary/30">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-primary">
              <Play className="h-5 w-5" />
              <h2 className="text-base font-bold text-foreground">1. Simulate Full Supply-Chain Journey</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Mints a new refrigerated Insulin glargine ERC-721 batch with unit Merkle tree, passes
              QA, transfers through Distributor (with IoT 2–8°C readings) → Wholesaler → Pharmacy,
              and dispenses 3 verified patient units on-chain.
            </p>
          </div>
          <Button
            disabled={running !== null}
            onClick={() =>
              void runScenario("full-journey", "Full Supply-Chain Journey", api.runDemoFullJourney)
            }
          >
            {running === "full-journey" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Run Full Journey (6+ Real Txs)
          </Button>
        </Card>

        <Card className="flex flex-col justify-between space-y-4 border-warning/35">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-warning">
              <ThermometerSnowflake className="h-5 w-5" />
              <h2 className="text-base font-bold text-foreground">2. Cold-Chain Temperature Breach</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Dispatches a 2–8°C Insulin batch, logs a compliant 4.5°C checkpoint, then simulates a
              reefer truck fault at <strong>15.4°C</strong>. The contract emits{" "}
              <code className="font-mono text-xs">TemperatureBreach</code> and auto-flags the batch.
            </p>
          </div>
          <Button
            variant="warning"
            disabled={running !== null}
            onClick={() =>
              void runScenario(
                "cold-chain",
                "Cold-Chain Breach Simulation",
                api.runDemoColdChainBreach,
              )
            }
          >
            {running === "cold-chain" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ThermometerSnowflake className="h-4 w-4" />
            )}
            Trigger Real 15.4°C Breach
          </Button>
        </Card>

        <Card className="flex flex-col justify-between space-y-4 border-danger/35">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-danger">
              <AlertOctagon className="h-5 w-5" />
              <h2 className="text-base font-bold text-foreground">3. Class I Regulatory Recall</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Issues a real on-chain <code className="font-mono text-xs">recallBatch()</code> as the
              Regulator, permanently locking transfers/dispensing, then submits a stakeholder{" "}
              <code className="font-mono text-xs">acknowledgeRecall()</code> transaction.
            </p>
          </div>
          <Button
            variant="danger"
            disabled={running !== null}
            onClick={() =>
              void runScenario("recall", "Regulatory Recall & Ack", () => api.runDemoRecall())
            }
          >
            {running === "recall" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <AlertOctagon className="h-4 w-4" />
            )}
            Execute On-Chain Recall
          </Button>
        </Card>

        <Card className="flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-danger">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="text-base font-bold text-foreground">4. Counterfeit Package Scan</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Calls <code className="font-mono text-xs">verifyBatch(999888)</code> on-chain,
              receives <code className="font-mono text-xs">exists=false</code>, logs a suspicious
              scan alert, and broadcasts an instant Regulator notification.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={running !== null}
            onClick={() =>
              void runScenario("counterfeit", "Counterfeit Scan Alert", api.runDemoCounterfeit)
            }
          >
            {running === "counterfeit" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldAlert className="h-4 w-4" />
            )}
            Simulate Counterfeit QR Scan
          </Button>
        </Card>
      </div>

      {/* Live Execution Log */}
      {displayedSteps.length > 0 && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-foreground">
              Live On-Chain Transaction Progress{" "}
              {lastResult?.scenario ? `— ${lastResult.scenario}` : ""}
            </h3>
            {lastResult?.batchId && (
              <div className="flex items-center gap-2">
                <Link to={`/verify?batchId=${lastResult.batchId}`}>
                  <Button size="sm" variant="outline">
                    Verify Batch #{lastResult.batchId}
                  </Button>
                </Link>
                {lastResult.batchId < 900000 && (
                  <Link to={`/batches/${lastResult.batchId}`}>
                    <Button size="sm">Inspect Batch Details</Button>
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {displayedSteps.map((step, idx) => (
              <motion.div
                key={`${step.step}-${idx}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className={`flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                  step.status === "danger"
                    ? "border-danger/35 bg-danger/5"
                    : "border-border bg-background/60"
                }`}
              >
                <div className="flex items-start gap-3">
                  {step.status === "danger" ? (
                    <AlertOctagon className="mt-0.5 h-5 w-5 text-danger shrink-0" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-success shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Step {step.step}: {step.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {step.actor} — {step.detail}
                    </p>
                  </div>
                </div>
                {step.txHash && <BlockchainProofChip hash={step.txHash} type="tx" />}
              </motion.div>
            ))}
          </div>
        </Card>
      )}

      {/* Deployed Contract Addresses */}
      <Card className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider text-primary">
          Deployed Smart Contract Addresses (Chain {cfg?.chainId})
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cfg?.contracts &&
            Object.entries(cfg.contracts).map(([name, addr]) => (
              <div
                key={name}
                className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3.5 py-2.5"
              >
                <span className="text-sm font-semibold text-foreground">{name}</span>
                <BlockchainProofChip hash={String(addr)} type="address" />
              </div>
            ))}
        </div>
      </Card>
    </div>
  );
}
