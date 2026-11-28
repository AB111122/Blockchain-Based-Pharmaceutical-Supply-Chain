# PharmaChain — Backend REST & WebSocket API Documentation

Base URL: `http://localhost:4000` (proxied automatically at `/api` and `/ws` in Vite development).  
WebSocket Endpoint: `ws://localhost:4000/ws`

---

## 1. Architecture Overview

The PharmaChain backend is an Express + TypeScript + Prisma + PostgreSQL service paired with a **restart-safe, reorg-aware blockchain event indexer** ([indexer.ts](file:///d:/BT%20PROJ/Blockchain-Based-Pharmaceutical-Supply-Chain/backend/src/blockchain/indexer.ts)) and a real-time WebSocket push hub ([websocket.ts](file:///d:/BT%20PROJ/Blockchain-Based-Pharmaceutical-Supply-Chain/backend/src/services/websocket.ts)).

- **Canonical Source of Truth**: Ethereum smart contracts (`RoleRegistry`, `DrugRegistry`, `BatchManager`, `ColdChainMonitor`).
- **PostgreSQL Mirror**: Prisma schema ([schema.prisma](file:///d:/BT%20PROJ/Blockchain-Based-Pharmaceutical-Supply-Chain/backend/prisma/schema.prisma)) stores indexed `Participant`, `Drug`, `Batch`, `BatchEvent`, `TempLog`, `RecallAck`, `AuditLog`, `ScanEvent`, `Notification`, and `IndexerState`.
- **Restart-Safety & Reorg Detection**: `IndexerState` persists `lastProcessedBlock`, `lastBlockHash`, `chainId`, and `deploymentAddress`. On startup or each 1.5s poll tick:
  - Resumes cleanly from `lastProcessedBlock + 1` in chunks of `2000` blocks using idempotent upserts (`@@unique([txHash, logIndex])`).
  - Automatically detects chain resets, contract redeployments, or block-hash mismatches (reorgs), resets derived mirror tables atomically inside a Prisma transaction, and replays from block `0`.

---

## 2. Health & Analytics

### `GET /api/health`
Verifies Express server availability and live PostgreSQL connectivity (`SELECT 1`).

**Response (`200 OK`)**
```json
{
  "status": "ok",
  "timestamp": "2026-11-29T04:05:00.000Z"
}
```

### `GET /api/analytics` *(alias: `GET /api/stats/overview`)*
Returns real-time supply-chain KPIs, chart datasets, recent immutable audit events, indexer block cursor, and IPFS mode.

**Response (`200 OK`)**
```json
{
  "kpis": {
    "totalBatches": 4,
    "totalDrugs": 4,
    "verifiedScans": 0,
    "suspiciousScans": 0,
    "activeParticipants": 5,
    "pendingParticipants": 1,
    "recalls": 0,
    "flagged": 0,
    "expired": 0,
    "healthy": 4,
    "tempBreaches": 0
  },
  "charts": {
    "participantsByRole": [{ "role": "Manufacturer", "count": 1 }],
    "batchesByStatus": [{ "status": "PartiallyDispensed", "count": 1 }],
    "batchesByMonth": [{ "month": "2026-11", "count": 4 }],
    "healthBreakdown": [
      { "name": "Healthy", "value": 4, "color": "#10b981" }
    ],
    "regionalDistribution": [{ "region": "CA, USA", "batches": 1 }]
  },
  "recentActivity": [],
  "indexer": {
    "lastProcessedBlock": 38,
    "chainId": 31337,
    "network": "localhost"
  },
  "ipfs": {
    "mode": "dev-local",
    "isDevMode": true,
    "label": "DEV MODE — Local Content-Hash Store (PINATA_JWT not configured)",
    "gatewayBase": "/api/ipfs"
  }
}
```

---

## 3. Participants & Drug Catalog

### `GET /api/participants`
Lists mirrored `RoleRegistry` participants with optional filters.

| Query Param | Description |
|---|---|
| `role` | Filter by role (`Admin`, `Manufacturer`, `Distributor`, `Wholesaler`, `Pharmacy`, or `ALL`) |
| `status` | Filter by status (`Pending`, `Approved`, `Rejected`, `Revoked`, or `ALL`) |
| `search` | Case-insensitive match on `name`, `licenseNo`, `wallet`, or `location` |

**Response (`200 OK`)**: `{ "participants": [ ... ] }`

### `GET /api/participants/:wallet`
Returns the participant profile for `:wallet` (case-insensitive) plus up to 30 most recent `AuditLog` entries involving that wallet.

**Response (`200 OK`)**: `{ "participant": { ... } | null, "activity": [ ... ] }`

### `GET /api/drugs`
Lists registered pharmaceutical formulations with associated batch counts (`_count.batches`).

| Query Param | Description |
|---|---|
| `manufacturer` | Filter by manufacturer wallet address |
| `search` | Case-insensitive match on `name`, `genericName`, `approvalNo`, or `atcCode` |

**Response (`200 OK`)**: `{ "drugs": [ ... ] }`

---

## 4. Batches & Unit Merkle Tracking

### `GET /api/batches`
Returns enriched batches including `drug`, latest `tempLogs`, `recallAcks`, stakeholder metadata (`manufacturerInfo`, `ownerInfo`, `pendingToInfo`), `hasBreach`, and `unitSerials`.

| Query Param | Description |
|---|---|
| `status` | Filter by batch lifecycle status (or `ALL`) |
| `owner` | Filter by `currentOwner` wallet |
| `manufacturer` | Filter by `manufacturer` wallet |
| `pendingTo` | Filter by incoming shipment receiver (`pendingTo`) |
| `search` | Match exact `batchId`, `certificateCID`, `drug.name`, or `drug.genericName` |

### `GET /api/batches/:batchId`
Forces an indexer catch-up (`syncOnce()`), queries PostgreSQL, and performs live read-only on-chain verification (`BatchManager.verifyBatch()` + `BatchManager.verifyUnit()` for unit serials).

- **`200 OK`**: `{ "batch": { ... }, "onChainVerification": { exists, authentic, owner, status, isExpired, isRecalled, expiryDate, historyLength } }`
- **`400 Bad Request`**: Non-integer or `<= 0` `batchId`
- **`404 Not Found`**: Batch not indexed (still includes live `onChainVerification` if RPC is reachable)

### `GET /api/batches/:batchId/events`
Returns the ordered lifecycle `events`, `tempLogs`, and `recallAcks` for a specific batch.

- **`200 OK`**: `{ "batchId": 1, "events": [...], "tempLogs": [...], "recallAcks": [...] }`
- **`400 Bad Request`** / **`404 Not Found`**

### `POST /api/batches/:batchId/serials`
Stores the off-chain list of generated unit serial numbers **only** after recomputing the sorted-pair Merkle root and verifying it matches the canonical on-chain `BatchManager.getBatch(batchId).unitsMerkleRoot`.

**Request Body**: `{ "serials": ["PHC-B0001-U00001", "..."] }`  
**Response (`200 OK`)**: `{ "saved": true, "count": 20, "merkleRoot": "0x..." }`  
**Response (`400 Bad Request`)**: Invalid payload or Merkle root mismatch.

---

## 5. Events & Audit Log

### `GET /api/events` *(alias: `GET /api/audit`)*
Returns immutable indexed smart-contract events ordered newest-first (`blockNumber DESC, logIndex DESC`).

| Query Param | Description |
|---|---|
| `contractName` | `RoleRegistry`, `DrugRegistry`, `BatchManager`, `ColdChainMonitor`, or `ALL` |
| `eventName` | Exact Solidity event name (e.g., `BatchCreated`, `TemperatureBreach`) |
| `search` | Case-insensitive match on `summary`, `txHash`, `actor`, or `entityId` |
| `limit` | Max rows returned (default `200`, max `1000`) |

**Response (`200 OK`)**: `{ "logs": [ ... ] }`

### `GET /api/events/export.csv` *(alias: `GET /api/audit/export.csv`)*
Streams an RFC-4180 CSV download (`pharmachain-audit-log.csv`) of up to 1,000 immutable audit events.

---

## 6. Alerts, Notifications & Verification Scans

### `GET /api/alerts`
Aggregates active safety and compliance alerts across four feeds:
- `tempBreaches`: Recent out-of-range cold-chain readings (`breach = true`)
- `expiredStock`: Expired or expiring within 30 days (excluding fully `Dispensed` batches)
- `suspiciousScans`: Recent non-authentic verification scans
- `recalls`: All `Recalled` batches with owner info and `recallAcks`

### `POST /api/scans`
Records a consumer/pharmacy verification scan. Any verdict other than `AUTHENTIC` sets `suspicious = true`, creates an `Admin` notification, and immediately broadcasts `NOTIFICATION` and `ALERT` events over WebSocket.

**Request Body**
```json
{
  "batchIdInput": "999888",
  "batchId": null,
  "unitSerial": "PHC-FAKE-001",
  "verdict": "SUSPICIOUS",
  "reason": "Batch ID does not exist on-chain",
  "locationHint": "Public Verify Portal"
}
```
Allowed `verdict` values: `AUTHENTIC`, `SUSPICIOUS`, `RECALLED`, `EXPIRED`, `FLAGGED`.  
**Response (`201 Created`)**: `{ "scan": { ... } }`

### `GET /api/scans`
Returns up to 100 recent verification scans. Pass `?suspicious=true` to filter only suspicious/flagged/recalled/expired scans.

### `GET /api/notifications`
Returns up to 60 notifications matching global broadcasts (`targetRole = null && targetWallet = null`), `?role=<Role>`, and/or `?wallet=<0x...>`.

### `PATCH /api/notifications/:id/read`
Marks a single notification as read (`200 OK`, `400` on invalid ID, `404` if not found).

### `POST /api/notifications/read-all`
Marks all unread notifications as read (`200 OK`: `{ "ok": true }`).

---

## 7. IPFS Upload Proxy

### `GET /api/ipfs/status`
Reports whether Pinata production pinning (`PINATA_JWT` configured) or the DEV MODE local SHA-256 content-addressed store is active.

### `POST /api/ipfs/upload`
Accepts either:
1. `multipart/form-data` with field `file` (max 10 MB), **or**
2. `application/json` body `{ "json": { ... }, "filename": "coa.json" }`.

**Response (`201 Created`)**
```json
{
  "cid": "bafydev...",
  "mode": "dev-local",
  "url": "/api/ipfs/bafydev...",
  "filename": "coa.json",
  "size": 42,
  "sha256": "..."
}
```

### `GET /api/ipfs/:cid`
Serves a stored file (or deterministic CoA preview for seeded `bafydevcert*` CIDs) from the local DEV MODE store (`404` if unknown).

---

## 8. Local Demo & IoT Sensor Endpoints (`chainId === 31337`)

| Method | Endpoint | Body | Description |
|---|---|---|---|
| `GET` | `/api/demo/config` | — | Returns deployed contract addresses, chainId, network, and demo account metadata |
| `POST` | `/api/demo/full-journey` | — | Executes real on-chain Mint → QA → Distributor + IoT → Wholesaler → Pharmacy → Merkle Dispense |
| `POST` | `/api/demo/cold-chain-breach` | — | Dispatches 2–8°C insulin batch and logs a 15.4°C IoT breach triggering auto-flag |
| `POST` | `/api/demo/recall` | `{ batchId? }` | Executes on-chain `recallBatch` + `acknowledgeRecall` |
| `POST` | `/api/demo/counterfeit` | — | Calls `verifyBatch(999888)` on-chain and triggers counterfeit alert |
| `POST` | `/api/demo/iot-reading` | `{ batchId, tempC, lat, lng, locationLabel }` | Sends a real on-chain `ColdChainMonitor.logTemperature` tx |

---

## 9. WebSocket Push Protocol (`ws://localhost:4000/ws`)

Every message follows a unified envelope:
```json
{
  "type": "INDEXER_STATUS | CHAIN_EVENT | NOTIFICATION | ALERT | DEMO_PROGRESS",
  "timestamp": "2026-11-29T04:05:00.000Z",
  "data": {}
}
```

| Event Type | Trigger |
|---|---|
| `INDEXER_STATUS` | Sent immediately upon WebSocket client connection (`{ connected: true }`) |
| `CHAIN_EVENT` | Broadcast whenever the indexer ingests a new on-chain domain event into `AuditLog` |
| `NOTIFICATION` | Broadcast when a notification is persisted (registration request, incoming shipment, rejection, recall, breach, suspicious scan) |
| `ALERT` | Broadcast on suspicious verification scans and on-chain `TemperatureBreach` events |
| `DEMO_PROGRESS` | Broadcast step-by-step during live Demo Studio scenario execution |

---

## 10. Running Backend API Tests

```bash
# Generate Prisma client, compile TypeScript, and run Supertest + WebSocket integration suite
npm --prefix backend run prisma:generate
npm --prefix backend run build
npm --prefix backend test
```
