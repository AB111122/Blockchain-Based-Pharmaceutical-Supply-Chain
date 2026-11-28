import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Eye, UserPlus, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { getWriteContracts, ROLE_ENUM } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatDateTime } from "@/lib/utils";
import { Button, DialogModal, Input, Label, Select } from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/common/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { BlockchainProofChip } from "@/components/common/BlockchainProofChip";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

export function ParticipantsPage() {
  const queryClient = useQueryClient();
  const { signer, profile } = useWalletStore();
  const { executeTx } = useTxStore();

  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [reasonModal, setReasonModal] = useState<{
    mode: "reject" | "revoke";
    participant: any;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [detailWallet, setDetailWallet] = useState<string | null>(null);

  const [newForm, setNewForm] = useState({
    wallet: "",
    name: "",
    licenseNo: "",
    role: "Pharmacy",
    location: "",
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["participants", roleFilter, statusFilter],
    queryFn: () => api.getParticipants({ role: roleFilter, status: statusFilter }),
  });

  const { data: detailData } = useQuery({
    queryKey: ["participant-detail", detailWallet],
    queryFn: () => api.getParticipantDetail(detailWallet!),
    enabled: Boolean(detailWallet),
  });

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["participants"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const handleApprove = async (p: any) => {
    if (!signer) return;
    const res = await executeTx(
      `Approve ${p.name}`,
      async () => {
        const { roleRegistry } = await getWriteContracts(signer);
        return roleRegistry.approveParticipant(p.wallet);
      },
      { successMessage: `${p.name} approved as ${p.role} on RoleRegistry.` },
    );
    if (res) await refreshAll();
  };

  const handleReasonAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer || !reasonModal || !reason.trim()) return;

    const { mode, participant } = reasonModal;
    const res = await executeTx(
      mode === "reject" ? `Reject ${participant.name}` : `Revoke ${participant.name}`,
      async () => {
        const { roleRegistry } = await getWriteContracts(signer);
        return mode === "reject"
          ? roleRegistry.rejectParticipant(participant.wallet, reason.trim())
          : roleRegistry.revokeParticipant(participant.wallet, reason.trim());
      },
      {
        successMessage:
          mode === "reject"
            ? `Rejected registration for ${participant.name}.`
            : `Revoked on-chain access for ${participant.name}.`,
      },
    );
    if (res) {
      setReasonModal(null);
      setReason("");
      await refreshAll();
    }
  };

  const handleDirectRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer) return;
    const res = await executeTx(
      `Register ${newForm.name}`,
      async () => {
        const { roleRegistry } = await getWriteContracts(signer);
        return roleRegistry.registerParticipant(
          newForm.wallet.trim(),
          newForm.name.trim(),
          newForm.licenseNo.trim(),
          ROLE_ENUM[newForm.role as keyof typeof ROLE_ENUM],
          newForm.location.trim(),
        );
      },
      { successMessage: `${newForm.name} registered & approved on-chain.` },
    );
    if (res) {
      setRegisterOpen(false);
      setNewForm({ wallet: "", name: "", licenseNo: "", role: "Pharmacy", location: "" });
      await refreshAll();
    }
  };

  if (isLoading) return <LoadingState rows={5} />;
  if (isError) return <ErrorState message="Failed to load participants." onRetry={() => void refetch()} />;

  const isAdmin = Boolean(profile?.isAdmin);
  const participants = data?.participants || [];

  const columns: ColumnDef<any>[] = [
    {
      key: "name",
      header: "Organization",
      sortable: true,
      render: (p) => (
        <div>
          <p className="font-semibold text-foreground">{p.name}</p>
          <p className="text-xs text-muted-foreground">{p.location}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      sortable: true,
      render: (p) => (
        <span className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
          {p.role}
        </span>
      ),
    },
    {
      key: "licenseNo",
      header: "License No.",
      sortable: true,
      render: (p) => <span className="font-mono text-xs">{p.licenseNo}</span>,
    },
    {
      key: "wallet",
      header: "Wallet Proof",
      render: (p) => <BlockchainProofChip hash={p.wallet} type="address" />,
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      render: (p) => <StatusBadge status={p.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      render: (p) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => setDetailWallet(p.wallet)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {isAdmin && p.status === "Pending" && (
            <>
              <Button size="sm" variant="success" onClick={() => void handleApprove(p)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setReasonModal({ mode: "reject", participant: p })}
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </Button>
            </>
          )}
          {isAdmin && p.status === "Approved" && p.role !== "Admin" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setReasonModal({ mode: "revoke", participant: p })}
            >
              <Ban className="h-3.5 w-3.5 text-danger" /> Revoke
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Participant Registry & Licensing
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review pending self-service applications, approve licensed entities, or revoke compromised
            wallets on <code className="font-mono text-xs">RoleRegistry</code>.
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => setRegisterOpen(true)}>
            <UserPlus className="h-4 w-4" /> Register Participant
          </Button>
        )}
      </div>

      <DataTable
        data={participants}
        columns={columns}
        searchPlaceholder="Search name, license, location, wallet…"
        searchFields={(p) => `${p.name} ${p.licenseNo} ${p.location} ${p.wallet} ${p.role}`}
        filterElement={
          <>
            <Select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-40"
            >
              <option value="ALL">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Manufacturer">Manufacturer</option>
              <option value="Distributor">Distributor</option>
              <option value="Wholesaler">Wholesaler</option>
              <option value="Pharmacy">Pharmacy</option>
            </Select>
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-40"
            >
              <option value="ALL">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Revoked">Revoked</option>
            </Select>
          </>
        }
      />

      {/* Direct Registration Modal */}
      <DialogModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register & Approve Participant On-Chain"
      >
        <form onSubmit={handleDirectRegister} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-wallet">Wallet Address</Label>
            <Input
              id="p-wallet"
              value={newForm.wallet}
              onChange={(e) => setNewForm((s) => ({ ...s, wallet: e.target.value }))}
              placeholder="0x..."
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Organization Name</Label>
            <Input
              id="p-name"
              value={newForm.name}
              onChange={(e) => setNewForm((s) => ({ ...s, name: e.target.value }))}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-lic">License Number</Label>
              <Input
                id="p-lic"
                value={newForm.licenseNo}
                onChange={(e) => setNewForm((s) => ({ ...s, licenseNo: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-role">Role</Label>
              <Select
                id="p-role"
                value={newForm.role}
                onChange={(e) => setNewForm((s) => ({ ...s, role: e.target.value }))}
              >
                <option value="Manufacturer">Manufacturer</option>
                <option value="Distributor">Distributor</option>
                <option value="Wholesaler">Wholesaler</option>
                <option value="Pharmacy">Pharmacy</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-loc">Location</Label>
            <Input
              id="p-loc"
              value={newForm.location}
              onChange={(e) => setNewForm((s) => ({ ...s, location: e.target.value }))}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Register On-Chain</Button>
          </div>
        </form>
      </DialogModal>

      {/* Reject / Revoke Reason Modal */}
      <DialogModal
        open={Boolean(reasonModal)}
        onClose={() => setReasonModal(null)}
        title={
          reasonModal?.mode === "reject"
            ? `Reject ${reasonModal.participant.name}`
            : `Revoke ${reasonModal?.participant.name}`
        }
        description="This action writes an immutable regulatory reason to the blockchain."
      >
        <form onSubmit={handleReasonAction} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reason-input">Regulatory Reason</Label>
            <Input
              id="reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. License expired / GMP audit failure"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReasonModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm On-Chain
            </Button>
          </div>
        </form>
      </DialogModal>

      {/* Participant Activity Detail Modal */}
      <DialogModal
        open={Boolean(detailWallet)}
        onClose={() => setDetailWallet(null)}
        title={detailData?.participant?.name || "Participant Profile"}
        maxWidth="max-w-2xl"
      >
        {detailData?.participant && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Role & Status</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-semibold">{detailData.participant.role}</span>
                  <StatusBadge status={detailData.participant.status} />
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">License & Location</p>
                <p className="mt-1 font-mono text-xs">{detailData.participant.licenseNo}</p>
                <p className="text-xs text-muted-foreground">{detailData.participant.location}</p>
              </div>
              <div className="col-span-2">
                <BlockchainProofChip hash={detailData.participant.wallet} type="address" label="Wallet" />
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Recent On-Chain Activity ({detailData.activity?.length || 0})
              </h4>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {(detailData.activity || []).map((a: any) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{a.summary}</p>
                      <p className="text-muted-foreground">{formatDateTime(a.timestamp)}</p>
                    </div>
                    <BlockchainProofChip hash={a.txHash} type="tx" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DialogModal>
    </div>
  );
}
