import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { Button, Card, Input, Label } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function RegisterDrugPage() {
  const queryClient = useQueryClient();
  const { signer, profile } = useWalletStore();
  const { executeTx } = useTxStore();

  const [form, setForm] = useState({
    name: "",
    genericName: "",
    dosageForm: "Tablet",
    strength: "",
    storageConditions: "15°C to 25°C — Dry Ambient",
    approvalNo: "",
    atcCode: "",
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["drugs"],
    queryFn: () => api.getDrugs(),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer) return;

    const res = await executeTx(
      `Register Drug: ${form.name}`,
      async () => {
        const { drugRegistry } = await getWriteContracts(signer);
        return drugRegistry.registerDrug({
          name: form.name.trim(),
          genericName: form.genericName.trim(),
          dosageForm: form.dosageForm.trim(),
          strength: form.strength.trim(),
          storageConditions: form.storageConditions.trim(),
          approvalNo: form.approvalNo.trim(),
          atcCode: form.atcCode.trim(),
        });
      },
      { successMessage: `${form.name} registered permanently on DrugRegistry.` },
    );

    if (res) {
      setForm({
        name: "",
        genericName: "",
        dosageForm: "Tablet",
        strength: "",
        storageConditions: "15°C to 25°C — Dry Ambient",
        approvalNo: "",
        atcCode: "",
      });
      await queryClient.invalidateQueries({ queryKey: ["drugs"] });
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      key: "drugId",
      header: "ID",
      sortable: true,
      render: (d) => <span className="font-mono font-bold text-primary">#{d.drugId}</span>,
    },
    {
      key: "name",
      header: "Formulation",
      sortable: true,
      render: (d) => (
        <div>
          <p className="font-semibold text-foreground">{d.name}</p>
          <p className="text-xs text-muted-foreground">{d.genericName}</p>
        </div>
      ),
    },
    {
      key: "dosageForm",
      header: "Dosage / Strength",
      render: (d) => (
        <span className="text-xs text-foreground">
          {d.dosageForm} • <strong>{d.strength}</strong>
        </span>
      ),
    },
    {
      key: "storageConditions",
      header: "Storage",
      render: (d) => <span className="text-xs text-muted-foreground">{d.storageConditions}</span>,
    },
    {
      key: "approvalNo",
      header: "Approval / ATC",
      render: (d) => (
        <div className="font-mono text-xs">
          <p className="font-semibold text-foreground">{d.approvalNo}</p>
          <p className="text-muted-foreground">ATC: {d.atcCode}</p>
        </div>
      ),
    },
    {
      key: "batches",
      header: "Batches",
      render: (d) => <span className="font-mono text-xs font-bold">{d._count?.batches ?? 0}</span>,
    },
    {
      key: "txHash",
      header: "Proof",
      render: (d) => <BlockchainProofChip hash={d.txHash} type="tx" />,
    },
  ];

  const canRegister = profile?.role === "Manufacturer";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Pharmaceutical Drug Registry & Catalog
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Register regulatory-approved formulations on-chain. Duplicate approval numbers are
          cryptographically rejected by <code className="font-mono text-xs">DrugRegistry</code>.
        </p>
      </div>

      {canRegister && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-foreground">Register New Drug Formulation</h2>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="drug-name">Product Name</Label>
              <Input
                id="drug-name"
                value={form.name}
                onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="e.g. Metformin 500mg"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drug-generic">Generic Name</Label>
              <Input
                id="drug-generic"
                value={form.genericName}
                onChange={(e) => setForm((s) => ({ ...s, genericName: e.target.value }))}
                placeholder="e.g. Metformin Hydrochloride"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drug-dosage">Dosage Form</Label>
              <Input
                id="drug-dosage"
                value={form.dosageForm}
                onChange={(e) => setForm((s) => ({ ...s, dosageForm: e.target.value }))}
                placeholder="Tablet / Capsule / Injection"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drug-strength">Strength</Label>
              <Input
                id="drug-strength"
                value={form.strength}
                onChange={(e) => setForm((s) => ({ ...s, strength: e.target.value }))}
                placeholder="e.g. 500mg"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drug-approval">Regulatory Approval No. (Unique)</Label>
              <Input
                id="drug-approval"
                value={form.approvalNo}
                onChange={(e) => setForm((s) => ({ ...s, approvalNo: e.target.value }))}
                placeholder="e.g. NDA-2026-MET-500"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drug-atc">WHO ATC Code</Label>
              <Input
                id="drug-atc"
                value={form.atcCode}
                onChange={(e) => setForm((s) => ({ ...s, atcCode: e.target.value }))}
                placeholder="e.g. A10BA02"
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="drug-storage">Storage Conditions</Label>
              <Input
                id="drug-storage"
                value={form.storageConditions}
                onChange={(e) => setForm((s) => ({ ...s, storageConditions: e.target.value }))}
                required
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Button type="submit">
                <Plus className="h-4 w-4" /> Register Drug On-Chain
              </Button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorState message="Could not load registered drugs." onRetry={() => void refetch()} />
      ) : (
        <DataTable
          data={data?.drugs || []}
          columns={columns}
          searchPlaceholder="Search drug name, generic, approval number, ATC…"
          searchFields={(d) => `${d.name} ${d.genericName} ${d.approvalNo} ${d.atcCode}`}
        />
      )}
    </div>
  );
}
