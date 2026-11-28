const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => request<any>("/api/stats/overview"),
  getParticipants: (params?: { role?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.role) qs.set("role", params.role);
    if (params?.status) qs.set("status", params.status);
    if (params?.search) qs.set("search", params.search);
    return request<{ participants: any[] }>(`/api/participants?${qs.toString()}`);
  },
  getParticipantDetail: (wallet: string) =>
    request<{ participant: any; activity: any[] }>(`/api/participants/${wallet}`),
  getDrugs: (params?: { manufacturer?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.manufacturer) qs.set("manufacturer", params.manufacturer);
    if (params?.search) qs.set("search", params.search);
    return request<{ drugs: any[] }>(`/api/drugs?${qs.toString()}`);
  },
  getBatches: (params?: {
    status?: string;
    owner?: string;
    manufacturer?: string;
    pendingTo?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.owner) qs.set("owner", params.owner);
    if (params?.manufacturer) qs.set("manufacturer", params.manufacturer);
    if (params?.pendingTo) qs.set("pendingTo", params.pendingTo);
    if (params?.search) qs.set("search", params.search);
    return request<{ batches: any[] }>(`/api/batches?${qs.toString()}`);
  },
  getBatchDetail: (batchId: number | string) =>
    request<{ batch: any; onChainVerification: any }>(`/api/batches/${batchId}`),
  registerBatchSerials: (batchId: number, serials: string[]) =>
    request<{ saved: boolean; count: number; merkleRoot: string }>(
      `/api/batches/${batchId}/serials`,
      {
        method: "POST",
        body: JSON.stringify({ serials }),
      },
    ),
  logScan: (payload: {
    batchIdInput: string;
    batchId?: number | null;
    unitSerial?: string | null;
    verdict: "AUTHENTIC" | "SUSPICIOUS" | "RECALLED" | "EXPIRED" | "FLAGGED";
    reason?: string | null;
    locationHint?: string | null;
  }) =>
    request<{ scan: any }>("/api/scans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAlerts: () =>
    request<{
      tempBreaches: any[];
      expiredStock: any[];
      suspiciousScans: any[];
      recalls: any[];
    }>("/api/alerts"),
  getAuditLogs: (params?: { contractName?: string; eventName?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.contractName) qs.set("contractName", params.contractName);
    if (params?.eventName) qs.set("eventName", params.eventName);
    if (params?.search) qs.set("search", params.search);
    return request<{ logs: any[] }>(`/api/audit?${qs.toString()}`);
  },
  getNotifications: (params?: { role?: string; wallet?: string }) => {
    const qs = new URLSearchParams();
    if (params?.role) qs.set("role", params.role);
    if (params?.wallet) qs.set("wallet", params.wallet);
    return request<{ notifications: any[] }>(`/api/notifications?${qs.toString()}`);
  },
  markNotificationRead: (id: number) =>
    request<{ notification: any }>(`/api/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () =>
    request<{ ok: boolean }>("/api/notifications/read-all", { method: "POST" }),
  getIpfsStatus: () =>
    request<{ mode: "pinata" | "dev-local"; isDevMode: boolean; label: string; gatewayBase: string }>(
      "/api/ipfs/status",
    ),
  uploadIpfsFile: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{
      cid: string;
      mode: "pinata" | "dev-local";
      url: string;
      filename: string;
      size: number;
      sha256: string;
    }>("/api/ipfs/upload", { method: "POST", body: form });
  },
  uploadIpfsJson: (json: unknown, filename = "certificate-of-analysis.json") =>
    request<{
      cid: string;
      mode: "pinata" | "dev-local";
      url: string;
      filename: string;
      size: number;
      sha256: string;
    }>("/api/ipfs/upload", { method: "POST", body: JSON.stringify({ json, filename }) }),
  getDemoConfig: () => request<any>("/api/demo/config"),
  runDemoFullJourney: () => request<any>("/api/demo/full-journey", { method: "POST" }),
  runDemoColdChainBreach: () => request<any>("/api/demo/cold-chain-breach", { method: "POST" }),
  runDemoRecall: (batchId?: number) =>
    request<any>("/api/demo/recall", { method: "POST", body: JSON.stringify({ batchId }) }),
  runDemoCounterfeit: () => request<any>("/api/demo/counterfeit", { method: "POST" }),
  sendIotReading: (payload: {
    batchId: number;
    tempC: number;
    lat: number;
    lng: number;
    locationLabel: string;
  }) =>
    request<any>("/api/demo/iot-reading", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export function ipfsDocumentUrl(cid: string, gatewayBase = "/api/ipfs"): string {
  if (gatewayBase.startsWith("http")) {
    return `${gatewayBase.replace(/\/$/, "")}/${cid}`;
  }
  return `${API_BASE}${gatewayBase.replace(/\/$/, "")}/${cid}`;
}
