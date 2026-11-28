# PharmaChain — Backend REST & WebSocket API Reference

Base URL: `http://localhost:4000` (proxied automatically at `/api` and `/ws` in Vite development).

## Health & Stats

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Verifies Express server and PostgreSQL connectivity |
| `GET` | `/api/stats/overview` | Live KPI counters, chart series (batches/month, roles, health breakdown, regional distribution), recent activity, indexer block cursor, and IPFS mode |

## Participants & Drugs

| Method | Endpoint | Query / Body | Description |
|---|---|---|---|
| `GET` | `/api/participants` | `?role=&status=&search=` | Search and filter mirrored `RoleRegistry` participants |
| `GET` | `/api/participants/:wallet` | — | Participant profile + recent on-chain activity from `AuditLog` |
| `GET` | `/api/drugs` | `?manufacturer=&search=` | Search registered formulations with batch counts |

## Batches & Verification Scans

| Method | Endpoint | Query / Body | Description |
|---|---|---|---|
| `GET` | `/api/batches` | `?status=&owner=&manufacturer=&pendingTo=&search=` | Enriched batch list with drug metadata, stakeholder profiles, and breach indicators |
| `GET` | `/api/batches/:batchId` | — | Full batch record: lifecycle events, cold-chain logs, recall acks, live on-chain `verifyBatch()`, and on-chain `verifyUnit()` dispense status per serial |
| `POST` | `/api/batches/:batchId/serials` | `{ serials: string[] }` | Stores client-generated unit serial list off-chain ONLY after verifying its computed Merkle root equals on-chain `unitsMerkleRoot` |
| `POST` | `/api/scans` | `{ batchIdInput, batchId?, unitSerial?, verdict, reason?, locationHint? }` | Logs every public verification scan; automatically triggers Regulator alert & WebSocket push for non-authentic verdicts |
| `GET` | `/api/scans` | `?suspicious=true` | Lists verification scan history |

## Alerts, Audit Logs & Notifications

| Method | Endpoint | Query / Body | Description |
|---|---|---|---|
| `GET` | `/api/alerts` | — | Aggregates `tempBreaches`, `expiredStock`, `suspiciousScans`, and `recalls` (with acknowledgements) |
| `GET` | `/api/audit` | `?contractName=&eventName=&search=&limit=` | Filterable on-chain audit log with tx hashes and block numbers |
| `GET` | `/api/audit/export.csv` | — | Downloads RFC-4180 CSV export of immutable audit events |
| `GET` | `/api/notifications` | `?role=&wallet=` | Role- and wallet-scoped real-time notifications |
| `PATCH` | `/api/notifications/:id/read` | — | Marks a single notification read |
| `POST` | `/api/notifications/read-all` | — | Marks all unread notifications read |

## IPFS Certificate Storage

| Method | Endpoint | Body | Description |
|---|---|---|---|
| `GET` | `/api/ipfs/status` | — | Returns `{ mode: "pinata" | "dev-local", isDevMode, label, gatewayBase }` |
| `POST` | `/api/ipfs/upload` | `multipart/form-data (file)` OR `{ json, filename }` | Uploads certificate to Pinata (when `PINATA_JWT` is set) or DEV MODE local SHA-256 content-addressed store |
| `GET` | `/api/ipfs/:cid` | — | Serves certificate stored in local DEV MODE content-hash store |

## Demo & IoT Sensor Endpoints (Local Hardhat Chain 31337)

| Method | Endpoint | Body | Description |
|---|---|---|---|
| `GET` | `/api/demo/config` | — | Returns deployed contract addresses, chainId, network, and pre-funded demo account metadata |
| `POST` | `/api/demo/full-journey` | — | Executes real on-chain full lifecycle (Mint → QA → Distributor + IoT → Wholesaler → Pharmacy → Merkle Dispense) |
| `POST` | `/api/demo/cold-chain-breach` | — | Dispatches 2–8°C batch and logs real 15.4°C sensor breach triggering auto-flag |
| `POST` | `/api/demo/recall` | `{ batchId? }` | Executes real on-chain `recallBatch` + stakeholder `acknowledgeRecall` |
| `POST` | `/api/demo/counterfeit` | — | Calls `verifyBatch(999888)` on-chain and logs suspicious counterfeit scan alert |
| `POST` | `/api/demo/iot-reading` | `{ batchId, tempC, lat, lng, locationLabel }` | Sends a real on-chain `ColdChainMonitor.logTemperature` tx from the registered IoT sensor |

## WebSocket Protocol (`ws://localhost:4000/ws`)

Messages pushed from server to all connected browsers:
```json
{
  "type": "CHAIN_EVENT | NOTIFICATION | ALERT | DEMO_PROGRESS | INDEXER_STATUS",
  "timestamp": "2026-11-28T22:00:00.000Z",
  "data": { ... }
}
```
