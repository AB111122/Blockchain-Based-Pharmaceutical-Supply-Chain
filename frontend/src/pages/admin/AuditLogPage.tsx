import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { api } from "@/lib/api";
import { exportAuditLogPdf } from "@/lib/exportPdf";
import { formatDateTime, truncateHash } from "@/lib/utils";
import { Button, Select } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function AuditLogPage() {
  const [contractFilter, setContractFilter] = useState("ALL");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["audit-logs", contractFilter],
    queryFn: () => api.getAuditLogs({ contractName: contractFilter }),
  });

  if (isLoading) return <LoadingState rows={6} />;
  if (isError) return <ErrorState message="Failed to load on-chain audit log." onRetry={() => void refetch()} />;

  const logs = data?.logs || [];

  const columns: ColumnDef<any>[] = [
    {
      key: "blockNumber",
      header: "Block",
      sortable: true,
      render: (l) => <span className="font-mono text-xs font-semibold">#{l.blockNumber}</span>,
    },
    {
      key: "timestamp",
      header: "Timestamp",
      sortable: true,
      render: (l) => <span className="text-xs text-muted-foreground">{formatDateTime(l.timestamp)}</span>,
    },
    {
      key: "contractName",
      header: "Contract & Event",
      sortable: true,
      render: (l) => (
        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
          {l.contractName}.{l.eventName}
        </span>
      ),
    },
    {
      key: "summary",
      header: "Summary",
      render: (l) => <span className="text-sm text-foreground">{l.summary}</span>,
    },
    {
      key: "actor",
      header: "Actor",
      render: (l) => <span className="font-mono text-xs text-muted-foreground">{truncateHash(l.actor)}</span>,
    },
    {
      key: "txHash",
      header: "Blockchain Proof",
      render: (l) => <BlockchainProofChip hash={l.txHash} type="tx" />,
    },
  ];

  const apiBase = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Immutable Audit Log & Compliance Reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every state-changing smart contract event indexed from Ethereum with verifiable
            transaction proofs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a href={`${apiBase}/api/audit/export.csv`} download>
            <Button variant="outline" size="sm">
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
          </a>
          <Button size="sm" onClick={() => exportAuditLogPdf(logs)} disabled={!logs.length}>
            <Download className="h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      <DataTable
        data={logs}
        columns={columns}
        pageSize={12}
        searchPlaceholder="Search event summary, tx hash, actor…"
        searchFields={(l) => `${l.contractName} ${l.eventName} ${l.summary} ${l.txHash} ${l.actor}`}
        filterElement={
          <Select
            aria-label="Filter by contract"
            value={contractFilter}
            onChange={(e) => setContractFilter(e.target.value)}
            className="w-48"
          >
            <option value="ALL">All Contracts</option>
            <option value="RoleRegistry">RoleRegistry</option>
            <option value="DrugRegistry">DrugRegistry</option>
            <option value="BatchManager">BatchManager</option>
            <option value="ColdChainMonitor">ColdChainMonitor</option>
          </Select>
        }
      />
    </div>
  );
}
