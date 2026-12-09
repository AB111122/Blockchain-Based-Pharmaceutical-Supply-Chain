# PharmaChain — Smart Contract Test Cases & Coverage Report

## Automated Coverage Summary (`npx hardhat coverage`)

| Contract | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| `BatchManager.sol` | 100.00% | 97.50% | 100.00% | 99.33% |
| `ColdChainMonitor.sol` | 100.00% | 97.30% | 100.00% | 100.00% |
| `DrugRegistry.sol` | 100.00% | 95.45% | 100.00% | 100.00% |
| `RoleRegistry.sol` | 100.00% | 98.00% | 100.00% | 99.03% |
| **Total** | **100.00%** | **97.39%** | **100.00%** | **99.44%** |

All **24 smart-contract tests** (`npx hardhat test`) and **10 backend Supertest + WebSocket API tests** (`npm --prefix backend test`) pass, exceeding the **>90% line and branch coverage** target on every individual contract.

---

## Test Suite Breakdown

### 1. `test/RoleRegistry.test.ts`
- **TC-RR-01**: Constructor validates non-zero admin address and non-empty strings (`ZeroAddress`, `EmptyString`).
- **TC-RR-02**: Deployer initialized as approved Admin; secondary Admin registration works cleanly.
- **TC-RR-03**: Unauthorized `registerParticipant`, zero address, `Role.None`, empty strings, and duplicate active wallets revert with custom errors.
- **TC-RR-04**: Self-service `requestRegistration` rejects `None`/`Admin`, prevents duplicates while pending/approved, allows rejection with reason, allows re-application after rejection without duplicating address array slots, supports approval, and supports revocation (while blocking admin self-revocation).
- **TC-RR-05**: Pagination (`getParticipants`) edge cases and `Pausable` emergency stop enforcement.

### 2. `test/DrugRegistry.test.ts`
- **TC-DR-01**: Constructor rejects zero `roleRegistry` address.
- **TC-DR-02**: Only approved Manufacturers can register drugs; `DrugRegistered` emitted; duplicate `approvalNo` reverts with `DuplicateApprovalNumber`.
- **TC-DR-03**: Every required string field (`name`, `genericName`, `dosageForm`, `strength`, `storageConditions`, `approvalNo`, `atcCode`) validated against empty input.
- **TC-DR-04**: Admin or owning Manufacturer can toggle `setDrugActive`; pagination and `Pausable` guards verified.

### 3. `test/BatchManager.test.ts`
- **TC-BM-01**: Constructor validation and admin-only `setColdChainMonitor`.
- **TC-BM-02**: All `createBatch` validations (role, drug existence, drug active, mfg/expiry dates, quantity > 0, `minTemp < maxTemp`, non-empty CID, non-zero Merkle root), ERC-721 `ownerOf(1) == manufacturer`, and direct `transferFrom` blocked with `DirectTransferNotAllowed`.
- **TC-BM-03**: Explicit transition table checks, `approveQuality`, `initiateTransfer` role/status checks, `cancelTransfer`, `rejectTransfer` → `Rejected`, `resolveRejected` (both resume and escalate to `Recalled`), and revoked receiver protection on `acceptTransfer`.
- **TC-BM-04**: Admin `flagBatch` blocking transfers, `resolveFlag` (resume & recall), `recallBatch`, `acknowledgeRecall` (preventing duplicate ack & unapproved caller), `markExpired` (before/after expiry), `verifyBatch` on valid/expired/non-existent IDs, paginated `getBatchHistory`, and pause/unpause.
- **TC-BM-05**: Client-side Merkle proof generation & on-chain `verifyUnit`, partial dispensing (`ReceivedByPharmacy → PartiallyDispensed`), double-dispense prevention (`UnitAlreadyDispensed`), invalid proof rejection (`InvalidUnitProof`), over-quantity rejection, full dispense (`Dispensed`), and post-dispense regulatory recall.
- **TC-BM-06**: Approved manufacturer minting gate (unregistered, non-manufacturer, and revoked manufacturers revert `Unauthorized`), live authenticity revocation (`verifyBatch` returns `exists: true, authentic: false` after manufacturer revocation), and restoration of `authentic: true` upon re-approval.

### 4. `test/ColdChainMonitor.test.ts`
- **TC-CC-01**: Constructor zero-address checks.
- **TC-CC-02**: Sensor registration by Admin and owning approved org, duplicate prevention, unauthorized revocation block, and clean revocation.
- **TC-CC-03**: Valid temperature logging by registered IoT sensor & Admin, rejection of non-existent batches, empty locations, timestamp drift (>15m past / >5m future), unauthorized callers/org-mismatched sensors, automatic `TemperatureBreach` emission & `BatchFlagged` callback on too-warm and too-cold readings, safe idempotency on repeated breaches, pagination, and pause guards.

### 5. `test/EndToEndJourney.test.ts` & `test/EdgeBranches.test.ts`
- **TC-E2E-01**: Full lifecycle of `Insulin glargine 100IU/mL` (2–8°C) from Manufacturer → QA → Distributor (IoT sensor readings) → Wholesaler → Pharmacy → Merkle unit dispensing → zero-wallet consumer verification.
- **TC-EDGE-01..05**: Exhaustive branch tests across `whenNotPaused`, `batchMustExist`, `onlyAdmin`, `InvalidStatusTransition`, `flagBatchFromMonitor` early-return states (`Rejected`, `Recalled`, `Dispensed`, `Expired`), revoked handlers, expired transit cancellation, recalled dispense blocks, and sub-zero cold-chain breaches.

### 6. Backend API & WebSocket Integration Suite (`backend/tests/api.test.ts` — 10 tests)
- **TC-API-01**: `GET /api/health` database connectivity check.
- **TC-API-02**: `GET /api/participants` & `/api/participants/:wallet` role/status/search filtering and activity lookup.
- **TC-API-03**: `GET /api/drugs` formulation search and batch count aggregation.
- **TC-API-04**: `GET /api/batches`, `/api/batches/:batchId`, `/api/batches/:batchId/events`, and `/api/batches/:batchId/serials` input validation.
- **TC-API-05**: `GET /api/events`, `/api/audit`, and `/api/audit/export.csv` immutable audit log retrieval and RFC-4180 CSV export.
- **TC-API-06**: `GET /api/alerts` aggregation of temperature breaches, expired/near-expiry stock, suspicious scans, and recalls.
- **TC-API-07**: `POST /api/scans` & `GET /api/scans?suspicious=true` persistence plus real-time WebSocket `ALERT` and `NOTIFICATION` push verification.
- **TC-API-08**: `GET /api/notifications`, `PATCH /api/notifications/:id/read` (including `400` and `404`), and `POST /api/notifications/read-all`.
- **TC-API-09**: `GET /api/stats/overview` and `GET /api/analytics` KPI counters, charts, and indexer metadata.
- **TC-API-10**: `GET /api/ipfs/status`, `POST /api/ipfs/upload` (JSON & multipart file), and `GET /api/ipfs/:cid` round-trip retrieval.
