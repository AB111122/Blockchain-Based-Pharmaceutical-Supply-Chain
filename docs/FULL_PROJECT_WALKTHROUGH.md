# PharmaChain — Complete Project Walkthrough & Technical Report Reference

> **Purpose of this Document**: This is a self-contained, end-to-end engineering walkthrough of **PharmaChain (Blockchain-Based Pharmaceutical Supply Chain)** designed to be used directly as the source material for an academic thesis, capstone report, technical whitepaper, or viva presentation. Every architecture diagram, contract metric, gas figure, test result, API endpoint, file path, and screenshot listed below reflects the verified, implemented repository state.

---

## Table of Contents

1. [Executive Summary & Abstract](#1-executive-summary--abstract)
2. [Problem Statement, Motivation & Literature Gap](#2-problem-statement-motivation--literature-gap)
3. [System Objectives & Stakeholder Actors](#3-system-objectives--stakeholder-actors)
4. [Technology Stack & Repository Structure](#4-technology-stack--repository-structure)
5. [System & Data-Flow Architecture](#5-system--data-flow-architecture)
6. [Smart Contract Layer Deep Dive](#6-smart-contract-layer-deep-dive)
7. [On-Chain vs. Off-Chain Data Model](#7-on-chain-vs-off-chain-data-model)
8. [Backend Service, Restart-Safe Indexer, IPFS & WebSocket Hub](#8-backend-service-restart-safe-indexer-ipfs--websocket-hub)
9. [Frontend Application & Page-by-Page Walkthrough](#9-frontend-application--page-by-page-walkthrough)
10. [Demo Orchestration, Seeded Data & CLI Utilities](#10-demo-orchestration-seeded-data--cli-utilities)
11. [Testing, Coverage, Gas Report & E2E Verification Results](#11-testing-coverage-gas-report--e2e-verification-results)
12. [Security Analysis & Threat Model](#12-security-analysis--threat-model)
13. [Known Limitations & Production Hardening Path](#13-known-limitations--production-hardening-path)
14. [Future Scope, Conclusion & Related Documentation](#14-future-scope-conclusion--related-documentation)

---

## 1. Executive Summary & Abstract

Counterfeit and substandard medicines, silent cold-chain temperature excursions, opaque custody handoffs, and slow regulatory recalls pose severe threats to global public health. **PharmaChain** is a full-stack decentralized pharmaceutical traceability platform built on **Ethereum (Solidity `0.8.24` + OpenZeppelin v5.1)**, a **Node.js/Express/Prisma/PostgreSQL** event-indexing backend with live **WebSocket** push, **IPFS** content-addressed Certificate of Analysis storage, and a responsive **React 18 + TypeScript + TailwindCSS** web application.

Every medicine batch is minted as an **ERC-721 token (`tokenId == batchId`)** whose direct `transferFrom` shortcuts are disabled at the EVM level. Custody moves exclusively through a **two-step handshake (`initiateTransfer` → `acceptTransfer` / `rejectTransfer` / `cancelTransfer`)** governed by an explicit **12-state bitmask state machine** and strict supply-chain role ordering (`Manufacturer → Distributor → Wholesaler → Pharmacy`). Instead of minting prohibitively expensive per-unit NFTs, each batch commits an $O(1)$ **double-hashed Merkle root (`unitsMerkleRoot`)** of unit serial numbers on-chain; pharmacies submit cryptographic Merkle proofs during `dispenseUnits()`, permanently preventing serial cloning and double-dispensing. Automated cold-chain telemetry (`ColdChainMonitor`) validates sensor ownership and timestamp drift bounds (`[-900s, +300s]`), automatically flagging batches on thermal excursions. Finally, any patient or hospital can scan a QR code on `/verify` using a **read-only JSON-RPC provider—requiring zero cryptocurrency wallet**—to inspect authenticity, provenance, cold-chain compliance, and unit dispense status in real time.

### Headline Verification Metrics
- **4 Modular Smart Contracts** — all compiled below the 24.576 KiB EIP-170 runtime limit (largest: `BatchManager.sol` at `22.831 KiB`).
- **24 / 24 Smart Contract Tests Passing** — **100.00% Statement**, **100.00% Function**, **99.44% Line**, and **97.39% Branch** coverage (every individual contract >95% across all metrics).
- **10 / 10 Backend Supertest + WebSocket Integration Tests Passing** — including live restart-safety and reorg-recovery verification.
- **22+ Full-Stack Application Pages Verified via Playwright E2E (`npm run e2e`)** — executing real on-chain transactions across all roles with **0 console errors** and **31 automated screenshots** captured in `docs/screenshots/`.

---

## 2. Problem Statement, Motivation & Literature Gap

### 2.1 Core Industry Problems
1. **Counterfeit & Substandard Medicines**: According to WHO estimates, roughly 1 in 10 medical products in low- and middle-income countries is substandard or falsified. Serialized barcodes stored in isolated vendor databases are easily cloned.
2. **Fragmented End-to-End Traceability**: Manufacturers, third-party logistics (3PL) distributors, wholesalers, and hospital pharmacies maintain disconnected ERP systems, preventing downstream verification of upstream provenance.
3. **Unmonitored Cold-Chain Excursions**: Temperature-sensitive biologics (e.g., *Insulin glargine 100IU/mL*, requiring 2–8°C) degrade silently when refrigerated trucks or warehouses breach thermal limits without immutable tamper-evident logging.
4. **Slow & Unverifiable Recalls**: Traditional email/fax recall notices take days or weeks to reach dispensing points and provide no cryptographic proof that pharmacies acknowledged and quarantined affected stock.

### 2.2 Literature Gap & How PharmaChain Solves It

| Limitation in Existing Prototypes | PharmaChain's Architectural Solution |
|---|---|
| Minting 1 NFT per pill/unit causes prohibitive gas costs and state bloat | **Hybrid ERC-721 + Merkle Root**: 1 ERC-721 token per batch (`tokenId == batchId`) + a single `bytes32 unitsMerkleRoot` per batch with per-leaf dispense locks (`_dispensedUnits[batchId][leaf]`) |
| Allowing raw ERC-721 `transferFrom()` lets actors bypass workflow steps | **Locked Custody Handshake**: `_update()` overrides ERC-721 to revert `DirectTransferNotAllowed`; transfers require `initiateTransfer` + `acceptTransfer` with strict role-order enforcement |
| Storing certificates/analytics on-chain bloats gas or uses mock frontend data | **CQRS + IPFS Hybrid**: Canonical state & CID hashes live on-chain; binary CoAs live on Pinata IPFS (with visible DEV MODE fallback); a restart-safe PostgreSQL indexer powers search, charts, and alerts |
| Requiring patients to install MetaMask to check medicine authenticity | **Zero-Wallet Public Verification**: `/verify` uses a read-only JSON-RPC provider calling free view functions (`verifyBatch`, `verifyUnit`) and logs suspicious scans to alert regulators in real time |

---

## 3. System Objectives & Stakeholder Actors

PharmaChain enforces strict separation of duties across **6 human/organizational roles** plus **registered IoT cold-chain sensors**:

| Actor | Wallet Required? | Core Responsibilities & On-Chain Permissions |
|---|:---:|---|
| **1. Admin / Regulator** | Yes | Approves, rejects, or revokes participants (`RoleRegistry`); monitors all batches and alerts; resolves `Flagged` or `Rejected` batches (resume or escalate to `Recalled`); issues recalls; pauses/unpauses contracts in emergencies; exports PDF/CSV audit reports |
| **2. Manufacturer** | Yes | Registers unique drug formulations (`DrugRegistry`); mints ERC-721 medicine batches with client-side Merkle roots & IPFS Certificates of Analysis (`BatchManager`); performs QA release (`approveQuality`); prints single/bulk QR labels; dispatches to Distributors; recalls own batches |
| **3. Distributor** | Yes | Accepts/rejects incoming shipments from Manufacturers with condition checks; logs GPS & temperature telemetry checkpoints; registers org-scoped IoT sensors (`ColdChainMonitor`); manages FEFO inventory; transfers custody to Wholesalers |
| **4. Wholesaler** | Yes | Receives batches from Distributors; monitors cold-chain compliance and near-expiry stock; initiates transfers to approved Pharmacies/Hospitals |
| **5. Pharmacy / Hospital** | Yes | Scans QR and verifies batch authenticity against the blockchain **before** accepting custody; dispenses serialized units via Merkle proofs (`dispenseUnits`, preventing double-dispense); monitors low-stock/expiry alerts; acknowledges recalls on-chain (`acknowledgeRecall`) |
| **6. Consumer / Patient** | **No** | Scans QR code or enters Batch ID (+ optional Unit Serial) on `/verify` to verify authenticity (`AUTHENTIC`, `SUSPICIOUS`, `RECALLED`, `EXPIRED`, `FLAGGED`), inspect custody timeline, temperature chart, route map, and Merkle unit status |
| **7. Registered IoT Sensor** | Device Key | Submits timestamp-bounded temperature & GPS readings (`ColdChainMonitor.logTemperature`) strictly scoped to its owning organization's custody or pending transit; triggers automatic `TemperatureBreach` + batch quarantine flagging |

*(Full function-by-function matrix is maintained in [`docs/ROLE_MATRIX.md`](./ROLE_MATRIX.md).)*

---

## 4. Technology Stack & Repository Structure

### 4.1 Technology Stack (Pinned Versions)

| Layer | Technologies & Libraries |
|---|---|
| **Smart Contracts & Blockchain** | Solidity `0.8.24` (`evmVersion: cancun`, optimizer `200` runs), OpenZeppelin Contracts `v5.1.0` (`AccessControl`, `Pausable`, `ReentrancyGuard`, `ERC721`, `MerkleProof`), Hardhat `2.22.15`, `@nomicfoundation/hardhat-toolbox` `5.0.0`, TypeChain (ethers v6 target), Chai `4.4.1`, `solidity-coverage` `0.8.13`, `hardhat-gas-reporter` `1.0.10`, `hardhat-contract-sizer` `2.10.0` |
| **Backend & Indexing** | Node.js (TypeScript `5.6.3`), Express `4.21.1`, Prisma ORM `5.22.0`, PostgreSQL 16 (`docker-compose.yml` + `embedded-postgres` dev/test fallback), `ws` `8.18.0` WebSocket Server, `ethers` `6.13.4`, `zod` `3.23.8`, `helmet` `8.0.0`, `multer` `1.4.5`, Pinata IPFS API + local SHA-256 content-hash fallback, Vitest `5.1.2` + Supertest `7.3.2` |
| **Frontend Web Application** | React `18.3.1`, Vite `5.4.11`, TypeScript `5.6.3`, TailwindCSS `3.4.15`, Radix UI / shadcn primitives, Framer Motion `11.11.17`, Recharts `2.13.3`, Lucide React `0.460.0`, `ethers` `6.13.4`, WalletConnect (`@walletconnect/ethereum-provider` `2.17.1`), React Router `6.28.0`, TanStack Query `5.60.5`, Zustand `5.0.1`, React-Leaflet `4.2.1` + Leaflet `1.9.4`, `qrcode.react` `4.1.0`, `html5-qrcode` `2.3.8`, `jsPDF` `2.5.2` + `jspdf-autotable` `3.8.4`, `canvas-confetti` `1.9.3`, self-hosted `@fontsource/inter` `5.3.1` |
| **Quality & Verification** | Playwright `1.65.2` headless E2E automation, ESLint `9.15.0`, Prettier `3.3.3` (+ `prettier-plugin-solidity`) |

### 4.2 Annotated Repository Structure

```text
Blockchain-Based-Pharmaceutical-Supply-Chain/
├── contracts/
│   ├── RoleRegistry.sol                # AccessControl participant onboarding, approval, rejection, revocation
│   ├── DrugRegistry.sol                # Manufacturer drug catalog with unique approvalNo enforcement
│   ├── BatchManager.sol                # ERC-721 batches, 12-state bitmask, custody, Merkle units, recall, expiry
│   ├── ColdChainMonitor.sol            # IoT sensor registry, telemetry logging, timestamp drift, auto-flag callback
│   ├── interfaces/
│   │   ├── IRoleRegistry.sol
│   │   ├── IDrugRegistry.sol
│   │   └── IBatchManager.sol
│   └── libraries/
│       ├── PharmaTypes.sol             # Packed structs & enums (Role, Status, Batch, HistoryEntry, TempReading)
│       └── PharmaErrors.sol            # 45+ centralized gas-efficient custom errors
├── shared/
│   ├── merkle.ts                       # Deterministic unit serial generator & sorted-pair Merkle tree builder
│   ├── abis.json                       # Single-source-of-truth contract ABIs synced from Hardhat artifacts
│   ├── deployments.json                # Active deployed addresses, ABIs, demo accounts & seeded unit serials
│   └── typechain-types/                # 82 auto-generated ethers v6 TypeChain typings shared by backend & frontend
├── scripts/
│   ├── deploy-and-seed.ts              # Deploys all 4 contracts, wires roles, seeds 4 drugs, 4 batches, 6 accounts
│   ├── sync-artifacts.ts               # Extracts ABIs -> shared/abis.json
│   ├── dev-all.ts                      # One-command orchestrator (Postgres + Hardhat + Deploy + Backend + Frontend)
│   ├── demo-cli.ts                     # CLI real-transaction demo (full journey, breach, recall, counterfeit)
│   ├── iot-sensor.ts                   # CLI IoT sensor telemetry transmitter
│   └── e2e-playwright.ts               # Automated headless Playwright verification across all 23 routes
├── test/
│   ├── helpers.ts                      # Reusable Hardhat fixtures & enum constants
│   ├── RoleRegistry.test.ts            # 5 test suites
│   ├── DrugRegistry.test.ts            # 4 test suites
│   ├── BatchManager.test.ts            # 6 test suites (incl. double-dispense & revoked-minter authenticity)
│   ├── ColdChainMonitor.test.ts        # 3 test suites
│   ├── EdgeBranches.test.ts            # 5 exhaustive branch/revert/pause/expiry/recall suites
│   └── EndToEndJourney.test.ts         # Full manufacturer-to-patient insulin lifecycle integration test
├── backend/
│   ├── prisma/schema.prisma            # 10 PostgreSQL tables (IndexerState, Participant, Drug, Batch, etc.)
│   ├── src/
│   │   ├── index.ts / app.ts / config.ts / db.ts
│   │   ├── blockchain/provider.ts      # Typed TypeChain contract instances over ethers v6 JsonRpcProvider
│   │   ├── blockchain/indexer.ts       # Restart-safe, reorg-aware block poller & Prisma state mirror
│   │   ├── services/ipfs.ts            # Pinata JWT pinning + DEV MODE SHA-256 local store
│   │   ├── services/websocket.ts       # Real-time WebSocket broadcast hub (/ws)
│   │   ├── services/demoService.ts     # Real-transaction scenario runner (gated to chainId 31337)
│   │   └── routes/                     # 10 REST routers (participants, drugs, batches, audit, alerts, scans, notifications, stats, ipfs, demo)
│   └── tests/api.test.ts               # 10 Supertest + WebSocket integration tests
├── frontend/
│   └── src/
│       ├── components/layout/          # AppShell (collapsible sidebar, top bar, breadcrumbs, banners), RoleGuard
│       ├── components/common/          # StatusBadge, BlockchainProofChip, DataTable, BatchTimeline, TempChart, RouteMap, QRScanner, QRLabelModal, TxModal, StateViews
│       ├── hooks/useRealtimeSync.ts    # WebSocket + ethers v6 provider.on + polling fallback
│       ├── lib/                        # blockchain.ts (TypeChain), api.ts, exportPdf.ts, utils.ts
│       ├── store/                      # Zustand stores (Wallet, Tx, Theme, Realtime)
│       └── pages/                      # 22+ pages grouped by public/, admin/, manufacturer/, logistics/, pharmacy/, common/
├── docs/                               # Full documentation suite + 31 E2E screenshots (docs/screenshots/)
├── docker-compose.yml                  # PostgreSQL 16 container configuration
├── hardhat.config.ts                   # Solidity 0.8.24, optimizer, contract-sizer, gas-reporter, TypeChain config
└── .env.example                        # Environment template (zero hardcoded secrets)
```

---

## 5. System & Data-Flow Architecture

### 5.1 High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React 18 + Vite + TypeScript)"]
        UI["Role Portals & Public Verify UI"]
        Wallet["MetaMask (EIP-1193) / WalletConnect / Local RPC Signer"]
        ReadRPC["Read-Only JSON-RPC Provider (No Wallet Verify)"]
        WSClient["WebSocket Live Feed + Ethers v6 Event Listener"]
    end

    subgraph Chain["Ethereum EVM Blockchain (Hardhat 31337 / Sepolia)"]
        RR["RoleRegistry\n(AccessControl + Pausable)"]
        DR["DrugRegistry\n(Unique ApprovalNo Catalog)"]
        BM["BatchManager (ERC-721)\n(State Machine + Custody + Merkle Units + Recall/Expiry)"]
        CCM["ColdChainMonitor\n(Sensors + Temp Logs + Auto-Flag Callback)"]
    end

    subgraph Backend["Backend Service (Node.js + Express + TypeScript)"]
        API["REST API (/api/*)"]
        Indexer["Restart-Safe & Reorg-Aware Event Indexer"]
        WSHub["WebSocket Broadcast Hub (/ws)"]
        IPFS["IPFS Service (Pinata JWT / DEV MODE Local Store)"]
    end

    subgraph Storage["Off-Chain Storage"]
        PG[("PostgreSQL 16 (Prisma ORM)")]
        Pinata[("Pinata IPFS / Local Content-Hash Store")]
    end

    UI --> Wallet --> Chain
    UI --> ReadRPC --> BM
    UI --> API
    WSClient <--> WSHub
    API <--> PG
    API --> IPFS --> Pinata
    Indexer -->|Poll & Parse Logs| Chain
    Indexer -->|Upsert Mirror State| PG
    Indexer -->|Push Live Events & Alerts| WSHub
    CCM -->|Auto-Flag Breach| BM
    BM --> RR
    BM --> DR
    DR --> RR
    CCM --> RR
```

### 5.2 CQRS Event-Sourced Data Flow

```mermaid
flowchart LR
    A["Stakeholder Action\n(Register / Mint / Transfer / Log Temp / Dispense)"] --> B["Signed On-Chain Transaction"]
    B --> C["Smart Contract Validation\n(Role + State Machine + Merkle Proof + Drift Check)"]
    C --> D["State Committed & Event Emitted\n(Canonical Source of Truth)"]
    D --> E["Backend Event Indexer\n(Tracks lastProcessedBlock & lastBlockHash)"]
    E --> F["PostgreSQL Mirror\n(Search, Analytics, Audit Logs, Notifications)"]
    E --> G["WebSocket Hub Push"]
    G --> H["Frontend Query Cache Invalidation\n& Live Activity Feed Update"]
    C -.->|Certificate CID Only| I["Pinata IPFS / DEV Local Hash Store"]
```

### 5.3 End-to-End Batch Journey Sequence Diagram

```mermaid
sequenceDiagram
    actor Admin as Regulator / Admin
    actor Mfg as Manufacturer
    actor Dist as Distributor
    participant Sensor as IoT Cold-Chain Sensor
    actor Whl as Wholesaler
    actor Phm as Pharmacy / Hospital
    actor Patient as Consumer (No Wallet)
    participant Chain as PharmaChain Smart Contracts

    Admin->>Chain: registerParticipant(Mfg, Dist, Whl, Phm)
    Admin->>Chain: registerSensor(Sensor, Dist)
    Mfg->>Chain: registerDrug(Insulin glargine 100IU/mL)
    Mfg->>Chain: createBatch(drugId, 2-8C, certCID, unitsMerkleRoot)
    Note over Chain: Mints ERC-721 tokenId == batchId (Status: Manufactured)
    Mfg->>Chain: approveQuality(batchId)
    Note over Chain: Manufactured -> QualityApproved

    Mfg->>Chain: initiateTransfer(batchId, Dist)
    Note over Chain: QualityApproved -> InTransit
    Sensor->>Chain: logTemperature(batchId, 4.2C, lat, lng, ts)
    Dist->>Chain: acceptTransfer(batchId)
    Note over Chain: ERC-721 custody -> Dist (ReceivedByDistributor)

    Dist->>Chain: initiateTransfer(batchId, Whl)
    Whl->>Chain: acceptTransfer(batchId)
    Note over Chain: ERC-721 custody -> Whl (ReceivedByWholesaler)

    Whl->>Chain: initiateTransfer(batchId, Phm)
    Phm->>Chain: verifyBatch(batchId) [read-only]
    Phm->>Chain: acceptTransfer(batchId)
    Note over Chain: ERC-721 custody -> Phm (ReceivedByPharmacy)

    Phm->>Chain: dispenseUnits(batchId, serials[], proofs[])
    Note over Chain: Verifies Merkle proofs, marks leaves dispensed, decrements remainingQuantity

    Patient->>Chain: verifyBatch(batchId) & verifyUnit(batchId, serial, proof)
    Chain-->>Patient: AUTHENTIC + Full Provenance + Cold-Chain Compliance
```

### 5.4 Modular Design Justification: Why `ColdChainMonitor` Is a Separate Contract

1. **EIP-170 24 KiB Bytecode Limit**: With Solidity `0.8.24` (`optimizer: 200 runs`), `BatchManager.sol` compiles to **`22.831 KiB`** deployed bytecode (`23.776 KiB` initcode) and `ColdChainMonitor.sol` compiles to **`7.684 KiB`** (`8.078 KiB` initcode). Combining telemetry storage, sensor lifecycle management, and ERC-721 custody/Merkle dispensing in one contract would exceed ~30 KiB and fail Ethereum's `24.576 KiB` EIP-170 limit.
2. **Separation of Concerns & Least-Privilege Coupling**: `BatchManager` focuses strictly on ERC-721 ownership, the 12-state transition bitmask, two-step custody, Merkle unit dispensing, recall, and expiry. `ColdChainMonitor` owns sensor registration/revocation, timestamp drift validation, and telemetry logs, communicating with `BatchManager` exclusively through read-only `IBatchManager` views (`batchExists`, `getBatchOwnerAndPending`, `getTempBounds`) and a single restricted callback `flagBatchFromMonitor()` (`msg.sender == coldChainMonitor`).
3. **Independent Circuit Breaking & Future Upgradability**: Regulators can pause telemetry via `ColdChainMonitor.pause()` without freezing emergency recalls or custody resolution in `BatchManager`, and can upgrade to an EIP-712 hardware-attested sensor module in production via `BatchManager.setColdChainMonitor(newMonitor)` without migrating ERC-721 batch tokens or provenance history.

---

## 6. Smart Contract Layer Deep Dive

### 6.1 Deployed Contract Sizes (`hardhat-contract-sizer`)

| Contract | Deployed Size (KiB) | Initcode Size (KiB) | EIP-170 Cap (24.576 KiB) | Inheritance |
|---|---:|---:|:---:|---|
| `RoleRegistry.sol` | `9.697` | `11.567` | PASS | `AccessControl`, `Pausable` |
| `DrugRegistry.sol` | `7.226` | `7.426` | PASS | `Pausable` |
| `BatchManager.sol` | `22.831` | `23.776` | PASS | `ERC721`, `Pausable`, `ReentrancyGuard` |
| `ColdChainMonitor.sol` | `7.684` | `8.078` | PASS | `Pausable`, `ReentrancyGuard` |

### 6.2 Core Contract Responsibilities

#### A. `RoleRegistry.sol`
- Manages 5 roles (`Admin`, `Manufacturer`, `Distributor`, `Wholesaler`, `Pharmacy`) and 4 active statuses (`Pending`, `Approved`, `Rejected`, `Revoked`).
- Supports direct admin onboarding (`registerParticipant`) and self-service registration (`requestRegistration`, which rejects `None`/`Admin` and prevents duplicate pending/approved applications while allowing rejected wallets to re-apply without duplicating array entries).
- `approveParticipant`, `rejectParticipant`, and `revokeParticipant` synchronize OpenZeppelin `AccessControl` grants (`REGULATOR_ROLE`, `MANUFACTURER_ROLE`, `DISTRIBUTOR_ROLE`, `WHOLESALER_ROLE`, `PHARMACY_ROLE`). Self-revocation by an Admin is explicitly blocked.

#### B. `DrugRegistry.sol`
- Allows only approved Manufacturers to register canonical drug formulations (`name`, `genericName`, `dosageForm`, `strength`, `storageConditions`, `approvalNo`, `atcCode`).
- Prevents duplicate regulatory approvals via `_approvalNoUsed[keccak256(bytes(approvalNo))]`, reverting with `DuplicateApprovalNumber`.
- Supports `setDrugActive(drugId, active)` by the Admin or owning Manufacturer to retire formulations from future batch minting without affecting historical batches.

#### C. `BatchManager.sol` (ERC-721)
- **Batch Tokenization**: Each batch is minted as ERC-721 `tokenId == batchId` to the calling approved Manufacturer; `quantity` and `remainingQuantity` are stored as `uint32` fields inside the packed `Batch` struct.
- **Blocked Direct Transfers**: Overrides OpenZeppelin `_update()` so any external `transferFrom` / `safeTransferFrom` reverts with `DirectTransferNotAllowed`; transfers only execute inside `acceptTransfer()` via an internal `_allowInternalTransfer` flag.
- **Explicit 12-State Bitmask State Machine**: Encoded in `isTransitionAllowed(from, to)` (`BatchManager.sol` L167–L202) and enforced by `_transitionStatus()`:

```mermaid
stateDiagram-v2
    [*] --> Manufactured : createBatch()
    Manufactured --> QualityApproved : approveQuality()
    QualityApproved --> InTransit : initiateTransfer(Dist)
    InTransit --> QualityApproved : cancelTransfer()
    InTransit --> ReceivedByDistributor : acceptTransfer(Dist)
    ReceivedByDistributor --> InTransit : initiateTransfer(Whl)
    InTransit --> ReceivedByWholesaler : acceptTransfer(Whl)
    ReceivedByWholesaler --> InTransit : initiateTransfer(Phm)
    InTransit --> ReceivedByPharmacy : acceptTransfer(Phm)
    ReceivedByPharmacy --> PartiallyDispensed : dispenseUnits(partial)
    ReceivedByPharmacy --> Dispensed : dispenseUnits(all)
    PartiallyDispensed --> PartiallyDispensed : dispenseUnits(partial)
    PartiallyDispensed --> Dispensed : dispenseUnits(remaining)

    InTransit --> Rejected : rejectTransfer()
    Rejected --> QualityApproved : resolveRejected(resume)
    Rejected --> ReceivedByDistributor : resolveRejected(resume)
    Rejected --> ReceivedByWholesaler : resolveRejected(resume)
    Rejected --> Recalled : resolveRejected(recall)

    Manufactured --> Flagged : breach / flagBatch()
    QualityApproved --> Flagged : breach / flagBatch()
    InTransit --> Flagged : breach / flagBatch()
    ReceivedByDistributor --> Flagged : breach / flagBatch()
    ReceivedByWholesaler --> Flagged : breach / flagBatch()
    ReceivedByPharmacy --> Flagged : breach / flagBatch()
    PartiallyDispensed --> Flagged : breach / flagBatch()
    Flagged --> InTransit : resolveFlag(resume)
    Flagged --> Recalled : resolveFlag(recall)

    Manufactured --> Expired : markExpired()
    QualityApproved --> Expired : markExpired()
    ReceivedByPharmacy --> Expired : markExpired()
    Dispensed --> Recalled : recallBatch() [Post-market alert]
    Expired --> Recalled : recallBatch()
    Recalled --> [*]
```

| Current Status | Allowed Next Statuses | Role / Trigger |
|---|---|---|
| `Manufactured` (0) | `QualityApproved`, `Flagged`, `Expired`, `Recalled` | Manufacturer/Admin QA; Admin/Monitor flag; Anyone past expiry; Admin/Mfg recall |
| `QualityApproved` (1) | `InTransit`, `Flagged`, `Expired`, `Recalled` | Manufacturer → Distributor transfer |
| `InTransit` (2) | `QualityApproved`, `ReceivedByDistributor`, `ReceivedByWholesaler`, `ReceivedByPharmacy`, `Rejected`, `Flagged`, `Expired`, `Recalled` | Sender cancel; Designated receiver accept/reject; Monitor breach; Expiry; Recall |
| `ReceivedByDistributor` (3) | `InTransit`, `Flagged`, `Expired`, `Recalled` | Distributor → Wholesaler transfer |
| `ReceivedByWholesaler` (4) | `InTransit`, `Flagged`, `Expired`, `Recalled` | Wholesaler → Pharmacy transfer |
| `ReceivedByPharmacy` (5) | `PartiallyDispensed`, `Dispensed`, `Flagged`, `Expired`, `Recalled` | Pharmacy Merkle unit dispense |
| `PartiallyDispensed` (6) | `PartiallyDispensed`, `Dispensed`, `Flagged`, `Expired`, `Recalled` | Pharmacy subsequent Merkle unit dispense |
| `Dispensed` (7) | `Recalled` | Post-market safety recall only (terminal for commerce) |
| `Expired` (9) | `Recalled` | Post-expiry safety recall only (terminal for commerce) |
| `Flagged` (10) | Saved `preSideStateStatus` or `Recalled` | Admin `resolveFlag(batchId, approveResume, reason)` |
| `Rejected` (11) | Sender's pre-transit status or `Recalled` | Admin `resolveRejected(batchId, resumeToPrevious, reason)` |
| `Recalled` (8) | *(None — Strictly Terminal)* | Holders may still call `acknowledgeRecall(batchId)` |

- **Cryptographic Unit-Level Merkle Tracking**:
  - Each unit serial $s$ in batch $b$ is domain-separated and double-hashed (matching OpenZeppelin v5 `MerkleProof` to prevent 64-byte second-preimage attacks):
    $$\text{leaf}(b, s) = \text{keccak256}\Big(\text{bytes.concat}\big(\text{keccak256}(\text{abi.encode}(b, s))\big)\Big)$$
  - Off-chain (`shared/merkle.ts`), leaves are sorted pairwise and hashed upward to compute `unitsMerkleRoot`, which is committed once at `createBatch()`.
  - During `dispenseUnits(batchId, serials[], proofs[])`, the holding approved Pharmacy proves each serial's membership; `_dispensedUnits[batchId][leaf]` is checked (reverting `UnitAlreadyDispensed` on replay) and permanently set to `true`.
  - Anyone can call free view `verifyUnit(batchId, serial, proof) -> (bool valid, bool dispensed)`.
- **Public Verification (`verifyBatch`)**: Returns `(exists, authentic, owner, status, isExpired, isRecalled, expiryDate, historyLength)` at zero gas. Crucially, `authentic` checks **both** `batch.mintedByApproved` **and live** `roleRegistry.isApprovedWithRole(batch.manufacturer, Manufacturer)` — so revoking a compromised manufacturer immediately flags their batches as `authentic = false`.
- **Recall & Expiry**:
  - `recallBatch(batchId, reason)` (Admin or batch Manufacturer) deletes any pending transfer and permanently blocks `initiateTransfer`, `acceptTransfer`, and `dispenseUnits`. Approved stakeholders call `acknowledgeRecall(batchId)` (idempotent-guarded via `RecallAlreadyAcknowledged`).
  - `markExpired(batchId)` is callable by **anyone** once `block.timestamp >= expiryDate`. Even before `markExpired()` is invoked, `approveQuality`, `initiateTransfer`, `acceptTransfer`, and `dispenseUnits` check `block.timestamp >= batch.expiryDate` and revert with `BatchAlreadyExpired`.

#### D. `ColdChainMonitor.sol`
- Manages IoT sensor wallets (`registerSensor`, `revokeSensor`) scoped to an owning approved organization (`ownerOrg`).
- `logTemperature(batchId, tempScaled, latScaled, lngScaled, locationLabel, readingTimestamp)`:
  - Temperatures use `int16` scaled $\times 10$ (e.g., `4.2°C = 42`, `-20.0°C = -200`), coordinates use `int32` scaled $\times 10^6$.
  - Authorizes only the batch's `currentOwner`, `pendingReceiver`, `Admin`, or an active sensor belonging to one of those approved organizations.
  - Enforces strict timestamp drift: `block.timestamp - 900 <= readingTimestamp <= block.timestamp + 300` (reverting `InvalidTimestamp` outside this window).
  - If `tempScaled < minTemp || tempScaled > maxTemp`, marks `breach = true`, emits `TemperatureBreach`, and calls `batchManager.flagBatchFromMonitor(batchId, reason)` to automatically quarantine the batch on-chain.

### 6.3 Gas Optimization Techniques
- **Custom Errors Only**: All 45+ revert conditions live in `PharmaErrors.sol` (saving ~20–30% deployment bytecode and per-revert gas vs. ASCII revert strings).
- **Storage Slot Packing**: `PharmaTypes.HistoryEntry` packs `(address actor [20B], BatchStatus status [1B], uint64 timestamp [8B])` = 29 bytes into a **single 32-byte EVM storage slot**; `Batch`, `PendingTransfer`, `TempReading`, and `Sensor` similarly group small integers (`uint64`, `uint32`, `int16`, `int32`, `bool`) into shared slots.
- **`calldata` Parameters & Paginated Views**: All external string/array arguments use `calldata`, and every array getter (`getParticipants`, `getDrugs`, `getBatchHistory`, `getTemperatureLogs`) enforces `(offset, limit)` pagination to prevent unbounded-loop DoS.

### 6.4 Complete Smart Contract Event Catalog

| Contract | Emitted Events |
|---|---|
| `RoleRegistry` | `ParticipantRegistered`, `RegistrationRequested`, `ParticipantApproved`, `ParticipantRejected`, `ParticipantRevoked` |
| `DrugRegistry` | `DrugRegistered`, `DrugStatusUpdated` |
| `BatchManager` | `ColdChainMonitorUpdated`, `BatchCreated`, `QualityApproved`, `TransferInitiated`, `TransferCancelled`, `TransferAccepted`, `TransferRejected`, `BatchFlagged`, `FlagResolved`, `RejectedResolved`, `UnitsDispensed`, `BatchRecalled`, `RecallAcknowledged`, `BatchExpired`, `BatchStatusChanged` |
| `ColdChainMonitor` | `SensorRegistered`, `SensorRevoked`, `TemperatureLogged`, `TemperatureBreach` |

---

## 7. On-Chain vs. Off-Chain Data Model

PharmaChain follows a strict **"Chain as Canonical Source of Truth"** architecture. PostgreSQL mirrors on-chain state for low-latency search, multi-filter tables, KPI aggregations, audit exports, notifications, and off-chain consumer scan analytics.

### 7.1 Responsibility Split

| Domain | On-Chain (Solidity Storage & Events) | Off-Chain (PostgreSQL + IPFS) |
|---|---|---|
| **Participants** | `RoleRegistry._participants[wallet]` + `AccessControl` roles | `Participant` table for search/filter; activity via `AuditLog` |
| **Drug Catalog** | `DrugRegistry._drugs[drugId]` + unique `approvalNo` hash | `Drug` table for search & batch count rollups |
| **Batches** | `BatchManager` ERC-721, `Batch`, `PendingTransfer`, `HistoryEntry[]` | `Batch` & `BatchEvent` tables + verified `unitSerialsJson` manifest |
| **Unit Serials** | `bytes32 unitsMerkleRoot` + `_dispensedUnits[batchId][leaf]` | Serial list cached only after recomputed root matches on-chain root |
| **Quality CoAs** | `string certificateCID` (CID pointer only) | Binary PDF/JSON pinned on Pinata IPFS (or DEV MODE local hash store) |
| **Telemetry** | `ColdChainMonitor._tempLogs[batchId]` + `_sensors[wallet]` | `TempLog` table for charts, maps, and breach alert feeds |
| **QR Scans** | Free `verifyBatch()` & `verifyUnit()` views | `ScanEvent` table recording scan verdicts & raising suspicious-scan alerts |
| **Indexer Cursor** | Canonical block numbers & block hashes | `IndexerState` (`lastProcessedBlock`, `lastBlockHash`, `deploymentAddress`) |

### 7.2 PostgreSQL Entity-Relationship Diagram (Prisma Schema)

```mermaid
erDiagram
    IndexerState {
        string id PK
        int chainId
        int lastProcessedBlock
        string lastBlockHash
        string deploymentAddress
        datetime updatedAt
    }
    Participant {
        string wallet PK
        string name
        string licenseNo
        string role
        string location
        string status
        string reason
        datetime registeredAt
        datetime updatedAt
        string txHash
    }
    Drug {
        int drugId PK
        string manufacturer
        string name
        string genericName
        string dosageForm
        string strength
        string storageConditions
        string approvalNo UK
        string atcCode
        boolean active
        datetime registeredAt
        string txHash
    }
    Batch {
        int batchId PK
        int drugId FK
        string manufacturer
        string currentOwner
        string pendingFrom
        string pendingTo
        datetime mfgDate
        datetime expiryDate
        int quantity
        int remainingQuantity
        int minTemp
        int maxTemp
        string status
        string certificateCID
        string unitsMerkleRoot
        string recallReason
        string flagReason
        string unitSerialsJson
        string txHash
    }
    BatchEvent {
        int id PK
        int batchId FK
        string eventName
        string actor
        string fromAddress
        string toAddress
        string status
        string details
        string txHash
        int blockNumber
        int logIndex
        datetime timestamp
    }
    TempLog {
        int id PK
        int batchId FK
        string recorder
        int tempScaled
        int latScaled
        int lngScaled
        string locationLabel
        boolean breach
        datetime timestamp
        string txHash
        int blockNumber
    }
    RecallAck {
        int id PK
        int batchId FK
        string holder
        datetime timestamp
        string txHash
    }
    ScanEvent {
        int id PK
        string batchIdInput
        int batchId FK
        string unitSerial
        string verdict
        boolean suspicious
        string reason
        datetime scannedAt
    }
    AuditLog {
        int id PK
        string contractName
        string eventName
        string actor
        string entityId
        string summary
        string payloadJson
        string txHash
        int blockNumber
        int logIndex
        datetime timestamp
    }
    Notification {
        int id PK
        string targetRole
        string targetWallet
        string severity
        string title
        string message
        int batchId
        string txHash
        boolean read
        datetime createdAt
    }

    Drug ||--o{ Batch : "produces"
    Batch ||--o{ BatchEvent : "has_history"
    Batch ||--o{ TempLog : "has_telemetry"
    Batch ||--o{ RecallAck : "has_acks"
    Batch ||--o{ ScanEvent : "scanned_by"
```

---

## 8. Backend Service, Restart-Safe Indexer, IPFS & WebSocket Hub

### 8.1 Restart-Safe & Reorg-Aware Event Indexer (`backend/src/blockchain/indexer.ts`)
- Polls the Ethereum node every `1.5s` in bounded chunks of `2,000` blocks (`provider.getLogs`).
- Persists `(chainId, lastProcessedBlock, lastBlockHash, deploymentAddress)` in `IndexerState`.
- **Restart Safety**: On restart, compares the stored `lastBlockHash` against `provider.getBlock(lastProcessedBlock).hash`. If unchanged, resumes cleanly at `lastProcessedBlock + 1` using idempotent composite keys (`@@unique([txHash, logIndex])`) — verified live across backend restarts (`lastProcessedBlock: 44 → 44`, `auditLogs: 64 → 64`, zero duplicates).
- **Reorg / Redeploy Recovery**: If the chain height regresses, `deploymentAddress` changes, or `lastBlockHash` mismatches (testnet reorg), the indexer atomically wipes derived mirror tables inside a Prisma transaction and replays cleanly from block `0`.

### 8.2 IPFS Storage & DEV MODE Fallback (`backend/src/services/ipfs.ts`)
- When `PINATA_JWT` is present in `.env`, `POST /api/ipfs/upload` pins binary files (`multipart/form-data`, up to 10 MB) or JSON payloads directly to Pinata IPFS and returns the canonical IPFS CID.
- When `PINATA_JWT` is omitted, the backend transparently activates **DEV MODE Local Content-Hash Store** (`backend/local-ipfs/`), computes deterministic SHA-256 CIDs (`bafydev...`), anchors them on-chain, serves them at `GET /api/ipfs/:cid`, and exposes `isDevMode: true` via `/api/ipfs/status` so the frontend renders a prominent amber `IPFS DEV MODE ACTIVE` banner across every page.

### 8.3 REST API & WebSocket Summary (`docs/API.md`)

| Category | Endpoints |
|---|---|
| **Health & Analytics** | `GET /api/health`, `GET /api/analytics` (alias `/api/stats/overview`) |
| **Participants & Drugs** | `GET /api/participants`, `GET /api/participants/:wallet`, `GET /api/drugs` |
| **Batches & Serials** | `GET /api/batches`, `GET /api/batches/:batchId` (with live on-chain `verifyBatch`), `GET /api/batches/:batchId/events`, `POST /api/batches/:batchId/serials` (Merkle root verified) |
| **Audit & Compliance** | `GET /api/events` (alias `/api/audit`), `GET /api/events/export.csv` (alias `/api/audit/export.csv`) |
| **Alerts, Scans & Notifications** | `GET /api/alerts`, `POST /api/scans`, `GET /api/scans`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` |
| **IPFS Proxy** | `GET /api/ipfs/status`, `POST /api/ipfs/upload`, `GET /api/ipfs/:cid` |
| **Local Demo & IoT (`31337` only)** | `GET /api/demo/config`, `POST /api/demo/full-journey`, `POST /api/demo/cold-chain-breach`, `POST /api/demo/recall`, `POST /api/demo/counterfeit`, `POST /api/demo/iot-reading` |
| **WebSocket (`ws://localhost:4000/ws`)** | Unified JSON envelope broadcasting `INDEXER_STATUS`, `CHAIN_EVENT`, `NOTIFICATION`, `ALERT`, and `DEMO_PROGRESS` |

---

## 9. Frontend Application & Page-by-Page Walkthrough

### 9.1 Design System, Wallet Architecture & Real-Time Sync
- **Visual Language**: Health-tech / fintech glassmorphism cards (`rounded-2xl`), deep teal/blue primary palette, emerald success, amber warning, red danger, implemented via semantic CSS custom properties supporting **Light and Dark themes** (`frontend/src/index.css`) with self-hosted **Inter** typography (`@fontsource/inter`).
- **Reusable Core Primitives**:
  - `StatusBadge`: Color-coded, icon-consistent badges for all 12 batch states and 4 participant states.
  - `BlockchainProofChip`: Truncated tx/address/CID chip with one-click copy and block-explorer link.
  - `TxModal` & `useTxStore`: Full transaction lifecycle modal (`pending → confirming → confirmed / failed`) with `canvas-confetti` celebration and toast feedback on every on-chain write.
  - `DataTable`: Client-side search, sorting, filtering, and pagination.
  - `StateViews`: Consistent skeleton loading states, animated KPI counters, designed empty states, and retryable error states on every page.
- **Guards & Banners**:
  - `RoleGuard.tsx`: Protects `/admin/*`, `/manufacturer/*`, `/logistics/*`, and `/pharmacy/*` routes by checking the connected wallet's live on-chain role.
  - **Wrong-Network Guard** (`AppShell.tsx`): Detects when MetaMask is on a chain other than `31337` (or configured target) and offers a one-click `wallet_switchEthereumChain` / `wallet_addEthereumChain` button.
  - **IPFS DEV MODE Banner** (`AppShell.tsx`): Clearly displayed whenever Pinata JWT is not configured.
- **Triple-Layer Real-Time Sync (`useRealtimeSync.ts`)**: Subscribes simultaneously to backend WebSocket events (`/ws`), direct ethers v6 `provider.on` contract log listeners, and an 8-second polling fallback to keep KPIs, tables, activity feeds, and notification badges live without manual refreshes.

### 9.2 Complete Application Portal Inventory (22+ Pages)

| # | Portal / Page | Route | Key Capabilities & Real On-Chain Actions | E2E Screenshot Reference |
|---|---|---|---|---|
| 1 | **Landing** | `/` | Animated supply-chain hero, live chain/indexer KPIs, 4-step workflow, role cards, CTAs | `01-landing-light.png`, `02-landing-dark.png`, `08-mobile-landing.png` |
| 2 | **Verify Medicine** *(No Wallet)* | `/verify` | Camera QR scanner (`html5-qrcode`) or manual Batch ID + Unit Serial; green `AUTHENTIC` vs red `SUSPICIOUS`/`RECALLED`/`EXPIRED` verdict; Merkle unit proof check; animated custody timeline; Recharts temperature chart; React-Leaflet route map; logs scan to `POST /api/scans` | `06-verify-batch1-authentic.png`, `07-verify-batch999999-counterfeit.png`, `09-mobile-verify.png` |
| 3 | **Connect Wallet** | `/connect` | MetaMask (EIP-1193), WalletConnect v2, one-click local Hardhat role signers, role auto-redirect, on-chain `requestRegistration()` form for unregistered wallets | `04-connect-metamask-missing.png`, `05-connect-wrong-network.png` |
| 4 | **Admin Overview** | `/admin` | KPI cards, Recharts (batches/month, participants by role, health vs flagged/recalled), live WebSocket activity feed | `03-role-guard-admin.png`, `10-admin-overview.png` |
| 5 | **Admin Participants** | `/admin/participants` | Pending requests queue, `approveParticipant`, `rejectParticipant`, `revokeParticipant`, direct `registerParticipant`, activity history modal | `11-admin-participants.png` |
| 6 | **Admin Batch Monitor** | `/admin/batches` | Status filters, slide-over **Batch Details Drawer**, `resolveFlag`, `resolveRejected`, one-click `recallBatch` with reason | `12-admin-batches.png` |
| 7 | **Admin Alerts Center** | `/admin/alerts` | 4 real-time alert tabs: temperature breaches, expired/near-expiry (`markExpired`), suspicious scans, recalls & acknowledgements | `13-admin-alerts.png` |
| 8 | **Admin Audit Log** | `/admin/audit` | Contract & event filterable immutable on-chain event table with **CSV** and **jsPDF** compliance report export | `14-admin-audit.png` |
| 9 | **Manufacturer My Batches** | `/manufacturer` | Status chips, remaining quantity progress, expiry warnings, `approveQuality`, "Transfer to Distributor" modal | `15-manufacturer-batches.png` |
| 10 | **Manufacturer Drug Catalog** | `/manufacturer/drugs` | `DrugRegistry.registerDrug` form (duplicate `approvalNo` protection) + toggle active catalog table | `16-manufacturer-drugs.png` |
| 11 | **Manufacturer Create Batch Wizard** | `/manufacturer/create-batch` | 3-step wizard: batch specs → Certificate of Analysis upload to IPFS → client-side unit serial generation & Merkle root computation → `createBatch` tx → printable single/bulk QR labels & PDF (`QRLabelModal`) | `17-manufacturer-create-batch.png` |
| 12 | **Manufacturer Analytics** | `/manufacturer/analytics` | Monthly production trends, regional distribution chart, recall & quality metrics | `18-manufacturer-analytics.png` |
| 13 | **Logistics Incoming Shipments** | `/logistics` | Condition-inspection checklist + `acceptTransfer` / `rejectTransfer` (with reason) | `19-logistics-incoming.png` |
| 14 | **Logistics Inventory** | `/logistics/inventory` | Stock table sorted by FEFO (First-Expired, First-Out) with thermal compliance indicators | `20-logistics-inventory.png` |
| 15 | **Logistics Shipment Tracking** | `/logistics/tracking` | Live React-Leaflet route map, Recharts temperature chart, manual `logTemperature` checkpoint form, and real on-chain IoT compliant/breach sensor simulator buttons | `21-logistics-tracking.png` |
| 16 | **Logistics Outgoing Transfers** | `/logistics/transfers` | Filtered next-role approved recipient selector, `initiateTransfer`, pending transfer tracking & `cancelTransfer` | `22-logistics-transfers.png` |
| 17 | **Pharmacy Receive Stock** | `/pharmacy` | QR scan + mandatory read-only on-chain `verifyBatch` check prior to calling `acceptTransfer` | `23-pharmacy-receive.png` |
| 18 | **Pharmacy Inventory & Dispense** | `/pharmacy/inventory` | Low-stock & near-expiry alert banners; interactive Merkle unit dispense modal highlighting already-dispensed serials via on-chain `verifyUnit` before signing `dispenseUnits` | `24-pharmacy-inventory-dispense.png` |
| 19 | **Pharmacy Recall Notices** | `/pharmacy/recalls` | High-priority red recall banner listing affected batches, instructions, and on-chain `acknowledgeRecall` action | `25-pharmacy-recalls.png` |
| 20 | **Shared Batch Details** | `/batches/:batchId` | Reusable full dossier: metadata, CoA preview, unit serial dispense matrix, route map, temp chart, timeline, QR modal, and role-contextual action buttons | `26-batch-details.png` |
| 21 | **Notifications & Settings** | `/notifications`, `/settings` | Live WebSocket notifications inbox (mark read / mark all read), wallet/role profile, network diagnostics, dark/light theme switcher | `27-notifications.png`, `28-settings.png` |
| 22 | **Interactive Live Demo Studio** | `/demo` | One-click real-transaction triggers for Full Journey (6+ txs), Cold-Chain Breach (15.4°C auto-flag), Regulatory Recall + Ack, and Counterfeit QR Scan (`#999888`) with live step progress | `29-demo-full-journey.png`, `30-demo-breach.png`, `31-demo-recall.png` |

---

## 10. Demo Orchestration, Seeded Data & CLI Utilities

### 10.1 One-Command Startup (`npm run dev:all`)
`scripts/dev-all.ts` orchestrates the entire local environment automatically:
1. Starts PostgreSQL 16 via `docker compose up -d postgres` (with automatic local `embedded-postgres` fallback when Docker is absent) and runs `prisma db push`.
2. Launches the local Hardhat JSON-RPC node on `http://127.0.0.1:8545` (Chain ID `31337`).
3. Executes `scripts/deploy-and-seed.ts`, writing live contract addresses, ABIs, demo accounts, and unit Merkle manifests to `shared/deployments.json` and `frontend/src/generated/deployments.json`.
4. Launches the Express backend + restart-safe indexer + WebSocket hub on `http://localhost:4000`.
5. Launches the Vite React frontend on `http://localhost:5173`.

### 10.2 Seeded Initial Blockchain State (`scripts/deploy-and-seed.ts`)
- **Deployed Addresses (Hardhat `31337`)**:
  - `RoleRegistry`: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
  - `DrugRegistry`: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
  - `BatchManager`: `0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0`
  - `ColdChainMonitor`: `0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9`
- **6 Funded Demo Accounts**: Admin/Regulator (`#0`), Manufacturer — *NovaBio Pharma Labs* (`#1`), Distributor — *MedLogix Cold-Chain Logistics* (`#2`), Wholesaler — *HealthBridge National Wholesale* (`#3`), Pharmacy — *Metro Care Hospital Pharmacy* (`#4`), Consumer (`#5`), plus IoT Sensor (`#6`) and a pending applicant (*Apex Regional Pharmacy*, `#7`).
- **4 Seeded Drugs**: *Paracetamol 500mg*, *Amoxicillin 250mg*, *Insulin glargine 100IU/mL* (2–8°C cold chain), *Azithromycin 500mg*.
- **4 Seeded Batches**:
  - **Batch #1**: *Insulin glargine 100IU/mL* (2–8°C) — completed full Manufacturer → Distributor → Wholesaler → Pharmacy journey with 4 compliant IoT readings and 4/20 units dispensed (`PartiallyDispensed`).
  - **Batch #2**: *Paracetamol 500mg* — currently `ReceivedByDistributor` / ready for logistics demo.
  - **Batch #3**: *Amoxicillin 250mg* — `InTransit` to Pharmacy (`Receive Stock` demo).
  - **Batch #4**: *Azithromycin 500mg* — `QualityApproved` at Manufacturer (`Transfer` demo).

### 10.3 CLI Scripts
- `npm run demo:cli` (`scripts/demo-cli.ts`): Runs the full journey, cold-chain breach, recall + acknowledgement, and counterfeit scan as real transactions from the terminal.
- `npm run sensor:sim` (`scripts/iot-sensor.ts`): Sends a real on-chain `ColdChainMonitor.logTemperature` reading from the registered IoT sensor key (configurable via `BATCH_ID`, `TEMP_C`, `LOCATION`).

---

## 11. Testing, Coverage, Gas Report & E2E Verification Results

### 11.1 Smart Contract Coverage (`npx hardhat coverage` — **24 / 24 Passing**)

| Contract | % Statements | % Branches | % Functions | % Lines | Uncovered Lines |
|---|---:|---:|---:|---:|---|
| `BatchManager.sol` | **100.00%** | **97.50%** | **100.00%** | **99.33%** | `386`, `863` *(defensive unreachable guards)* |
| `ColdChainMonitor.sol` | **100.00%** | **97.30%** | **100.00%** | **100.00%** | — |
| `DrugRegistry.sol` | **100.00%** | **95.45%** | **100.00%** | **100.00%** | — |
| `RoleRegistry.sol` | **100.00%** | **98.00%** | **100.00%** | **99.03%** | `340` *(defensive unreachable guard)* |
| **Total (All Contracts)** | **100.00%** | **97.39%** | **100.00%** | **99.44%** | *(Target: >90% line & branch)* |

### 11.2 Critical Security Invariants — Proven by Dedicated Tests

| Invariant Verified | Contract Enforcement | Exact Automated Test Proof |
|---|---|---|
| Serial can never be dispensed twice | `BatchManager.dispenseUnits` (`_dispensedUnits[batchId][leaf]` → `UnitAlreadyDispensed`, L576–L579) | `BatchManager.test.ts` — *"enforces Merkle proof unit verification, prevents double dispense, and transitions to Dispensed"* |
| `markExpired` callable by anyone; transfer & dispense revert on expired batches | `BatchManager.markExpired` (L643–L652); expiry checks in `initiateTransfer`, `acceptTransfer`, `dispenseUnits` | `BatchManager.test.ts` (unprivileged `other` calls `markExpired`) & `EdgeBranches.test.ts` (`BatchAlreadyExpired` reverts) |
| Recall acknowledgement tracking & duplicate block | `BatchManager.acknowledgeRecall` (L624–L640) | `BatchManager.test.ts` — *"handles Flagged state resolution (resume & recall), recall acknowledgements, and expiry"* |
| Sender cancels transfer before acceptance | `BatchManager.cancelTransfer` (L358–L374) | `BatchManager.test.ts` — *"enforces explicit state transition table, quality approval, custody cancel/reject/resolve"* |
| `logTemperature` rejects timestamp drift | `ColdChainMonitor.logTemperature` (`[-900s, +300s]` → `InvalidTimestamp`, L149–L154) | `ColdChainMonitor.test.ts` — *"logs valid temperature checkpoints, rejects drift/unauthorized callers, and auto-flags breaches"* |
| Recalled batches cannot be transferred or dispensed | `BatchManager.recallBatch`, `initiateTransfer`, `acceptTransfer`, `dispenseUnits` (`BatchIsRecalled`) | `EdgeBranches.test.ts` (both `initiateTransfer` and `dispenseUnits` revert `BatchIsRecalled`) |
| Only approved manufacturers mint; revoked minter reported `authentic: false` | `BatchManager.createBatch` (L205–L215) & `verifyBatch` live check (L713–L718) | `BatchManager.test.ts` — *"restricts minting to approved manufacturers and reports revoked minter as not authentic in verifyBatch"* |

### 11.3 Gas Consumption Report (`REPORT_GAS=true npx hardhat test`, `solc 0.8.24`, 200 runs)

#### Key State-Changing Methods

| Contract | Method | Min Gas | Max Gas | Avg Gas |
|---|---|---:|---:|---:|
| `RoleRegistry` | `registerParticipant` | 84,094 | 226,831 | 184,412 |
| `RoleRegistry` | `requestRegistration` | 54,221 | 172,310 | 142,746 |
| `RoleRegistry` | `approveParticipant` | 64,173 | 64,173 | 64,173 |
| `RoleRegistry` | `revokeParticipant` | 43,669 | 46,347 | 44,273 |
| `DrugRegistry` | `registerDrug` | 303,936 | 321,300 | 318,948 |
| `BatchManager` | `createBatch` | 288,396 | 351,256 | 312,677 |
| `BatchManager` | `approveQuality` | 75,726 | 80,648 | 77,066 |
| `BatchManager` | `initiateTransfer` | 123,637 | 123,940 | 123,756 |
| `BatchManager` | `cancelTransfer` | 65,598 | 65,598 | 65,598 |
| `BatchManager` | `acceptTransfer` | 122,723 | 122,801 | 122,760 |
| `BatchManager` | `rejectTransfer` | 67,605 | 67,605 | 67,605 |
| `BatchManager` | `dispenseUnits` | 104,510 | 190,943 | 133,730 |
| `BatchManager` | `recallBatch` | 100,903 | 107,162 | 103,508 |
| `BatchManager` | `acknowledgeRecall` | 80,364 | 80,364 | 80,364 |
| `BatchManager` | `markExpired` | 68,928 | 68,928 | 68,928 |
| `ColdChainMonitor` | `registerSensor` | 50,754 | 151,582 | 133,576 |
| `ColdChainMonitor` | `logTemperature` | 126,078 | 200,060 | 154,521 |

#### Contract Deployment Gas

| Contract | Deployment Gas (Avg) | % of 60M Block Limit |
|---|---:|---:|
| `BatchManager` | 5,205,342 | 8.7% |
| `RoleRegistry` | 2,445,372 | 4.1% |
| `ColdChainMonitor` | 1,777,935 | 3.0% |
| `DrugRegistry` | 1,676,841 | 2.8% |

### 11.4 Backend, Build, Lint & Playwright E2E Verification Summary

| Verification Suite | Command | Result |
|---|---|---|
| Smart Contract Unit & Integration Tests | `npx hardhat test` | **PASS** — `24 / 24` passing |
| Smart Contract Coverage | `npx hardhat coverage` | **PASS** — `100%` Stmts / `97.39%` Branch / `100%` Funcs / `99.44%` Lines |
| Backend REST + WebSocket Tests | `npm --prefix backend test` | **PASS** — `10 / 10` passing (Supertest + `ws` + `embedded-postgres`) |
| Full Monorepo Build & TypeChain Sync | `npm run build:all` | **PASS** — Contracts + 82 TypeChain typings + Backend `tsc` + Frontend `vite build` |
| Static Analysis / Linting | `npm run lint` | **PASS** — `0` errors, `0` warnings across root, backend, and frontend |
| Headless Browser E2E Suite | `npm run e2e` | **PASS** — All 23 routes, real role txs, Admin Drawer, `/demo` scenarios, Mobile `390px`, **0 console errors**, 31 screenshots in `docs/screenshots/` |

### 11.5 Captured Report Figures (`docs/screenshots/`)

All 31 high-resolution PNG screenshots are saved in `docs/screenshots/` for direct insertion into your report:
- **Public & Guards**: `01-landing-light.png`, `02-landing-dark.png`, `03-role-guard-admin.png`, `04-connect-metamask-missing.png`, `05-connect-wrong-network.png`, `06-verify-batch1-authentic.png`, `07-verify-batch999999-counterfeit.png`, `08-mobile-landing.png`, `09-mobile-verify.png`
- **Admin Portal**: `10-admin-overview.png`, `11-admin-participants.png`, `12-admin-batches.png`, `13-admin-alerts.png`, `14-admin-audit.png`
- **Manufacturer Portal**: `15-manufacturer-batches.png`, `16-manufacturer-drugs.png`, `17-manufacturer-create-batch.png`, `18-manufacturer-analytics.png`
- **Distributor / Wholesaler Portal**: `19-logistics-incoming.png`, `20-logistics-inventory.png`, `21-logistics-tracking.png`, `22-logistics-transfers.png`
- **Pharmacy Portal**: `23-pharmacy-receive.png`, `24-pharmacy-inventory-dispense.png`, `25-pharmacy-recalls.png`
- **Common & Demo Studio**: `26-batch-details.png`, `27-notifications.png`, `28-settings.png`, `29-demo-full-journey.png`, `30-demo-breach.png`, `31-demo-recall.png`

---

## 12. Security Analysis & Threat Model

A dedicated threat analysis is maintained in [`docs/THREAT_MODEL.md`](./THREAT_MODEL.md). Below is the consolidated threat-to-mitigation matrix for inclusion in the Security Analysis chapter of your report:

| # | Threat Category | Target Contracts | Implemented On-Chain & Off-Chain Mitigations | Production Hardening |
|---|---|---|---|---|
| 1 | **Counterfeit Medicine Injection** | `DrugRegistry`, `BatchManager` | Manufacturer role check (`createBatch`), unique `approvalNo`, double-hashed `unitsMerkleRoot`, `_dispensedUnits` double-dispense lock, real-time suspicious scan alerts | Pair printed QR with tamper-evident NFC/HSM seals |
| 2 | **Transaction & Telemetry Replay** | `BatchManager`, `ColdChainMonitor` | EIP-155 nonces, strict bitmask transitions, deleted `_pendingTransfers`, consumed Merkle leaves, `[-900s, +300s]` timestamp drift check | Monotonic per-sensor sequence counters |
| 3 | **Unauthorized Custody / Workflow Bypass** | `BatchManager` | `_update()` blocks raw ERC-721 `transferFrom`, `_expectedNextRole()` enforces `Mfg → Dist → Whl → Phm`, two-step handshake, hard guards on `Expired`/`Recalled`/`Flagged` | Regulatory anomaly alerts over audit stream |
| 4 | **Front-Running & Race Conditions** | All 4 contracts | `recallBatch()` allowed from *any* non-Recalled state (including `InTransit` & `Dispensed`), live receiver re-check in `acceptTransfer()`, `ReentrancyGuard`, `Pausable` | Private RPC / Flashbots Protect for emergency recalls |
| 5 | **Role-Key Compromise** | `RoleRegistry`, `BatchManager` | Instant `revokeParticipant()`, live manufacturer check inside `verifyBatch()`, admin self-revocation guard, multi-admin support | Gnosis Safe multi-sig + Timelock for `DEFAULT_ADMIN_ROLE` |
| 6 | **IoT Sensor Spoofing** | `ColdChainMonitor`, `BatchManager` | Explicit sensor registry, custody-scoped authorization (`currentOwner`/`pendingReceiver`/`Admin`), instant `revokeSensor()` | Hardware secure element (`ATECC608A`/TPM) + EIP-712 attestations |
| 7 | **Merkle Second-Preimage & Read DoS** | All 4 contracts | Double-hashed `batchId`-bound leaves, paginated getters (`offset`, `limit`), single-slot packed `HistoryEntry` | Off-chain chunking for large dispense arrays |

---

## 13. Known Limitations & Production Hardening Path

Full engineering transparency is documented in [`docs/KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md):

1. **Simulated IoT Sensors**: Local telemetry is transmitted by a software-held Hardhat sensor key (`scripts/iot-sensor.ts` or `/logistics/tracking`) rather than physical hardware-attested silicon. Production requires BLE/LoRaWAN cold-chain loggers with secure elements (`ATECC608A` / TPM 2.0) signing EIP-712 payloads.
2. **Local-Only Default Blockchain (`31337`)**: `npm run dev:all` runs an ephemeral local Hardhat node with pre-funded demo signers (gated strictly to `chainId === 31337`). Production deploys to Sepolia (`npm run deploy:sepolia`) or an Ethereum Layer-2 rollup behind a multisig regulator wallet.
3. **Pinata IPFS Fallback (`DEV MODE`)**: When `PINATA_JWT` is unset, CoAs persist to local disk (`backend/local-ipfs/`) with deterministic SHA-256 CIDs and a visible UI warning banner. Production sets `PINATA_JWT` (or Filecoin/Web3.Storage cluster).
4. **Off-Chain Unit Serial Convenience Manifest**: On-chain storage commits only the $O(1)$ Merkle root and consumed leaf flags; the human-readable serial list is cached in PostgreSQL after Merkle-root verification. Production can pin an encrypted serial manifest alongside the CoA CID on IPFS.
5. **Embedded PostgreSQL Fallback**: `scripts/dev-all.ts` falls back to `embedded-postgres` when Docker is absent; production runs managed PostgreSQL 16 with TLS, automated backups, and read replicas.

---

## 14. Future Scope, Conclusion & Related Documentation

### 14.1 Future Scope
1. **Hardware IoT Sensor Attestation**: Deploying physical BLE/LoRaWAN temperature loggers with embedded secure elements (`ATECC608A` / TPM) signing EIP-712 attestations directly from refrigerated containers, swappable into `BatchManager` via `setColdChainMonitor()`.
2. **Zero-Knowledge Proofs (zk-SNARKs)**: Allowing wholesalers and pharmacies to prove batch provenance, regulatory licensing, and thermal compliance without exposing commercial volumes, trading partners, or pricing on a public ledger.
3. **Ethereum Layer-2 Rollup Deployment**: Deploying PharmaChain to Arbitrum, Optimism, Base, or Polygon zkEVM to cut per-transaction gas costs by >95% while inheriting Ethereum L1 security and finality.
4. **Government Drug-Database Integration**: Bridging `RoleRegistry` and `DrugRegistry` via decentralized oracles (e.g., Chainlink Functions) with FDA OpenFDA / DSCSA, EMA EudraGMDP, and WHO GS1 GTIN registries for automated license and NDC/ATC validation.

### 14.2 Conclusion
PharmaChain demonstrates that cryptographic pharmaceutical traceability can be both **gas-efficient** and **accessible to everyday patients**. By combining non-bypassable ERC-721 batch custody, $O(1)$ Merkle unit serialization, automated cold-chain breach quarantine, restart-safe PostgreSQL indexing, and zero-wallet QR verification—verified with **100% statement / 99.44% line / 97.39% branch smart-contract coverage** and **zero-error full-stack E2E browser execution**—the system provides a complete, auditable foundation for eliminating counterfeit and compromised medicines across the pharmaceutical supply chain.

### 14.3 Index of Sibling Documentation Files (`docs/`)
- [`docs/README.md`](./README.md) — Setup, installation, MetaMask localhost configuration, Sepolia deployment & CLI commands
- [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) — Mermaid system, data-flow, sequence & state-machine diagrams + contract split rationale
- [`docs/DATA_MODEL.md`](./DATA_MODEL.md) — On-chain vs. off-chain responsibility split & PostgreSQL ER diagram
- [`docs/ROLE_MATRIX.md`](./ROLE_MATRIX.md) — Complete role-permission & portal-route access matrix
- [`docs/CONTRACT_REFERENCE.md`](./CONTRACT_REFERENCE.md) — Smart contract ABI & function-level reference
- [`docs/API.md`](./API.md) — Backend REST API endpoints & WebSocket protocol specification
- [`docs/TEST_CASES.md`](./TEST_CASES.md) — Complete smart-contract & backend API test case breakdown
- [`docs/THREAT_MODEL.md`](./THREAT_MODEL.md) — 7-category security threat model & mitigation matrix
- [`docs/KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md) — Local-dev boundaries & production hardening path
- [`docs/PROJECT_REPORT.md`](./PROJECT_REPORT.md) — Condensed academic report chapter outline
- [`docs/VIVA_SCRIPT.md`](./VIVA_SCRIPT.md) — 5-minute live presentation & viva demonstration script
