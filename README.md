<div align="center">

# PharmaChain

### Blockchain-Based Pharmaceutical Supply Chain & Zero-Wallet Medicine Verification

*Tamper-proof end-to-end pharmaceutical batch tracking, cold-chain telemetry monitoring, cryptographic Merkle unit serialization, automated regulatory recalls, and instant QR authenticity verification on Ethereum.*

<p>
  <a href="https://github.com/AB111122/Blockchain-Based-Pharmaceutical-Supply-Chain">
    <img src="https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github" alt="GitHub Repository" />
  </a>
  <a href="https://blockchain-based-pharmaceutical-sup.vercel.app">
    <img src="https://img.shields.io/badge/Vercel-Live%20Deployment-000000?style=for-the-badge&logo=vercel" alt="Live Deployment" />
  </a>
  <a href="https://drive.google.com/file/d/1g2fqPhZS42rIUmSgjXMhCte_nPe5zpEp/view?usp=sharing">
    <img src="https://img.shields.io/badge/Demo%20Video-Watch%20on%20Google%20Drive-0d7490?style=for-the-badge&logo=googledrive&logoColor=white" alt="Demo Video" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/ERC--721-Batch%20Tokenization-0d7490?style=flat-square" alt="ERC-721 Batch Tokenization" />
  <img src="https://img.shields.io/badge/Merkle%20Proofs-Double--Dispense%20Lock-059669?style=flat-square" alt="Merkle Proofs" />
  <img src="https://img.shields.io/badge/Cold--Chain-Auto--Flagging-d97706?style=flat-square" alt="Cold-Chain Auto-Flagging" />
  <img src="https://img.shields.io/badge/QR%20Verify-Zero--Wallet%20Public-2563eb?style=flat-square" alt="Zero-Wallet Public Verify" />
  <img src="https://img.shields.io/badge/Contract%20Tests-24%2F24%20Passing-16a34a?style=flat-square" alt="24/24 Contract Tests" />
  <img src="https://img.shields.io/badge/Line%20Coverage-99.44%25-16a34a?style=flat-square" alt="99.44% Line Coverage" />
  <img src="https://img.shields.io/badge/Branch%20Coverage-97.39%25-16a34a?style=flat-square" alt="97.39% Branch Coverage" />
  <img src="https://img.shields.io/badge/E2E%20Playwright-23%20Routes%20%7C%200%20Errors-16a34a?style=flat-square" alt="Playwright E2E" />
</p>

<p>
  <img src="https://img.shields.io/badge/Solidity-0.8.24-363636?style=flat-square&logo=solidity" alt="Solidity 0.8.24" />
  <img src="https://img.shields.io/badge/OpenZeppelin-v5.1.0-4E5EE4?style=flat-square&logo=openzeppelin" alt="OpenZeppelin v5.1.0" />
  <img src="https://img.shields.io/badge/Hardhat-2.22.15-FFF100?style=flat-square&logo=ethereum&logoColor=black" alt="Hardhat" />
  <img src="https://img.shields.io/badge/TypeScript-5.6.3-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-18.3.1-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/Vite-5.4.11-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Express-4.21.1-000000?style=flat-square&logo=express" alt="Express" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Prisma-5.22.0-2D3748?style=flat-square&logo=prisma" alt="Prisma" />
  <img src="https://img.shields.io/badge/IPFS-Pinata%20%2B%20Local%20Dev-65C2CB?style=flat-square&logo=ipfs&logoColor=black" alt="IPFS" />
</p>

**Bahria University — Department of Computer Science** | Subject: Blockchain | December 2026

</div>

---

## Table of Contents

1. [Abstract](#1-abstract)
2. [Problem Statement](#2-problem-statement)
3. [Project Objectives and Scope](#3-project-objectives-and-scope)
4. [Proposed Solution and Research Gap](#4-proposed-solution-and-research-gap)
5. [Stakeholders and User Roles](#5-stakeholders-and-user-roles)
6. [Technology Stack and Repository Structure](#6-technology-stack-and-repository-structure)
7. [System Architecture](#7-system-architecture)
8. [Smart Contract Architecture](#8-smart-contract-architecture)
9. [Core Blockchain Features](#9-core-blockchain-features)
10. [On-Chain vs. Off-Chain Architecture](#10-on-chain-vs-off-chain-architecture)
11. [Backend Architecture](#11-backend-architecture)
12. [Frontend Architecture and Features](#12-frontend-architecture-and-features)
13. [Application Screenshots](#13-application-screenshots)
14. [Demo Orchestration and Setup](#14-demo-orchestration-and-setup)
15. [Installation and Execution Guide](#15-installation-and-execution-guide)
16. [Testing and Verification](#16-testing-and-verification)
17. [Security Analysis and Threat Model](#17-security-analysis-and-threat-model)
18. [Known Limitations](#18-known-limitations)
19. [Future Scope](#19-future-scope)
20. [Conclusion](#20-conclusion)
21. [Project Documentation and References](#21-project-documentation-and-references)
22. [Team Members](#22-team-members)

---

## 1. Abstract

Counterfeit and substandard medicines, silent cold-chain temperature excursions, opaque custody handoffs, and slow regulatory recalls pose severe threats to global public health. **PharmaChain** is a full-stack decentralized pharmaceutical traceability platform built on **Ethereum** (Solidity `0.8.24` [1] + OpenZeppelin `v5.1` [2]), a **Node.js / Express / Prisma / PostgreSQL** event-indexing backend with live **WebSocket** push, **IPFS** [3] content-addressed Certificate of Analysis (CoA) storage, and a responsive **React 18 + TypeScript + TailwindCSS** web application.

Every medicine batch is minted as an **ERC-721 token** [4] (`tokenId == batchId`) whose direct `transferFrom` shortcuts are disabled at the EVM level. Custody moves exclusively through a **two-step handshake** (`initiateTransfer` → `acceptTransfer` / `rejectTransfer` / `cancelTransfer`) governed by an explicit **12-state bitmask state machine** and strict supply-chain role ordering (`Manufacturer → Distributor → Wholesaler → Pharmacy`). Instead of minting prohibitively expensive per-unit NFTs, each batch commits an $O(1)$ **double-hashed Merkle root** (`unitsMerkleRoot`) of unit serial numbers on-chain [5]; pharmacies submit cryptographic Merkle proofs during `dispenseUnits()`, permanently preventing serial cloning and double-dispensing. Automated cold-chain telemetry (`ColdChainMonitor`) validates sensor ownership and timestamp drift bounds (`[-900s, +300s]`), automatically flagging batches on thermal excursions. Finally, any patient or hospital can scan a QR code on `/verify` using a **read-only JSON-RPC provider — requiring zero cryptocurrency wallet** — to inspect authenticity, provenance, cold-chain compliance, and unit dispense status in real time.

### Key Verified Results

- **4 Modular Smart Contracts** — all compiled below Ethereum's 24,576-byte (24 KiB) EIP-170 runtime limit [6] (largest: `BatchManager.sol` at `22.831 KiB`).
- **24 / 24 Smart Contract Tests Passing** — **100.00%** Statement, **100.00%** Function, **99.44%** Line, and **97.39%** Branch coverage (every individual contract exceeds 95% across all metrics).
- **10 / 10 Backend Supertest + WebSocket Integration Tests Passing** — including live restart-safety and reorg-recovery verification.
- **22+ Full-Stack Application Pages Verified via Playwright E2E (`npm run e2e`)** — executing real on-chain transactions across all roles with **0 console errors** and **31 automated screenshots** captured in [`docs/screenshots/`](docs/screenshots/).

---

## 2. Problem Statement

A pharmaceutical supply chain spans multiple independent organizations — manufacturers, third-party logistics (3PL) distributors, wholesalers, hospital pharmacies, and regulators — each traditionally maintaining isolated ERP records. Because medicines directly impact human life, a shared, append-only cryptographic ledger [7][8] paired with content-addressed off-chain document storage provides a single verifiable history of custody and storage compliance.

PharmaChain specifically targets four critical failures in existing pharmaceutical supply chains:

1. **Counterfeit and Substandard Medicines**: According to World Health Organization (WHO) estimates, roughly **1 in 10 medical products** in low- and middle-income countries is substandard or falsified [9]. Serialized barcodes stored in isolated vendor databases can be copied onto counterfeit packaging with no public mechanism to verify provenance or prior dispensing.
2. **Fragmented End-to-End Traceability**: Disconnected ERP silos across manufacturers, distributors, wholesalers, and pharmacies prevent downstream handlers and patients from cryptographically verifying upstream origin and custody handoffs.
3. **Unmonitored Cold-Chain Excursions**: Temperature-sensitive biologics (such as *Insulin glargine 100IU/mL*, requiring strict `2–8°C` refrigeration) lose potency silently when refrigerated trucks or storage depots suffer thermal excursions without immutable, tamper-evident telemetry logging.
4. **Slow and Unverifiable Recalls**: Traditional email, portal, and fax recall notices take days or weeks to propagate to dispensing points and offer no cryptographic proof that affected holders acknowledged and quarantined recalled stock.

---

## 3. Project Objectives and Scope

### Core Objectives

1. **Immutable Provenance**: Record participant registration, regulatory drug approvals, and batch custody transitions on the Ethereum blockchain.
2. **Role-Gated Execution**: Restrict every state-changing action to its authorized supply-chain role via smart-contract access control (`RoleRegistry`).
3. **Unit-Level Anti-Cloning**: Prevent serial fabrication and double-dispensing of medicine units using $O(1)$ on-chain Merkle roots and consumed-leaf locks.
4. **Automated Cold-Chain Enforcement**: Detect out-of-range temperature readings in transit or storage and automatically quarantine affected batches on-chain.
5. **Lifecycle Recall & Expiry Controls**: Enforce immediate regulatory/manufacturer recalls with on-chain holder acknowledgements (`acknowledgeRecall`) and automatic expiry blocks (`markExpired` and timestamp guards).
6. **Zero-Wallet Public Verification**: Enable patients and hospitals to verify medicine authenticity, full custody history, temperature compliance, and unit dispense state via QR codes without installing a Web3 wallet.

### Implementation Scope & Methodology

- **Scope**: Four modular Solidity smart contracts, a Node.js/Express backend event indexer + REST/WebSocket API + PostgreSQL mirror, and a 22+ page React 18 frontend running on a local Hardhat EVM network (`31337`) with a Sepolia testnet (`11155111`) deployment path and Vercel Services (`vercel.json`) cloud configuration. IoT cold-chain sensors are simulated in software (signing real on-chain transactions from registered sensor keys); physical hardware secure elements are outside the current scope (see [Section 18](#18-known-limitations)).
- **Methodology**: Layered three-tier engineering architecture (Smart Contract Layer → Backend CQRS Indexer & API Layer → React Frontend Portal Layer), verified end-to-end through Chai/Hardhat unit & branch-coverage tests, Vitest/Supertest API + WebSocket integration tests, static linting, and headless Playwright browser E2E automation.

---

## 4. Proposed Solution and Research Gap

Prior research has demonstrated that Ethereum smart contracts paired with decentralized off-chain storage can provide traceability and provenance in healthcare supply chains [10]. However, existing prototypes frequently suffer from four architectural limitations. **PharmaChain** directly resolves each gap:

| Limitation in Existing Prototypes | PharmaChain's Architectural Solution |
|---|---|
| **Minting 1 NFT per pill/unit** causes prohibitive gas costs and EVM state bloat | **Hybrid ERC-721 + Merkle Root**: 1 ERC-721 token per batch (`tokenId == batchId`) + a single `bytes32 unitsMerkleRoot` per batch with per-leaf dispense locks (`_dispensedUnits[batchId][leaf]`) |
| **Allowing raw ERC-721 `transferFrom()`** lets actors bypass workflow steps or skip roles | **Locked Custody Handshake**: `_update()` overrides ERC-721 to revert `DirectTransferNotAllowed`; transfers execute strictly via `initiateTransfer` + `acceptTransfer` with role-order enforcement |
| **Storing certificates/analytics on-chain** bloats gas, or prototypes rely on mock frontend data | **CQRS + IPFS Hybrid**: Canonical state and IPFS CIDs live on-chain; binary Certificates of Analysis live on Pinata IPFS (with visible DEV MODE fallback); a restart-safe PostgreSQL indexer powers search, charts, and alerts |
| **Requiring patients to install MetaMask** blocks real-world consumer verification | **Zero-Wallet Public Verification**: `/verify` uses a read-only JSON-RPC provider calling free view functions (`verifyBatch`, `verifyUnit`) and logs suspicious scans to alert regulators in real time |

---

## 5. Stakeholders and User Roles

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

<details>
<summary><strong>View Complete Smart-Contract Role-Permission Matrix</strong></summary>

| Contract & Function | Admin | Manufacturer | Distributor | Wholesaler | Pharmacy | Consumer | IoT Sensor |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `RoleRegistry.registerParticipant` / `approve` / `reject` / `revoke` | Yes | No | No | No | No | No | No |
| `RoleRegistry.requestRegistration` | No | Unreg only | Unreg only | Unreg only | Unreg only | Self-apply | No |
| `DrugRegistry.registerDrug` | No | Yes | No | No | No | No | No |
| `DrugRegistry.setDrugActive` | Yes | Own drug | No | No | No | No | No |
| `BatchManager.createBatch` | No | Yes | No | No | No | No | No |
| `BatchManager.approveQuality` | Yes | Own batch | No | No | No | No | No |
| `BatchManager.initiateTransfer` / `cancelTransfer` | No | Yes (→ Dist) | Yes (→ Whl) | Yes (→ Phm) | No | No | No |
| `BatchManager.acceptTransfer` / `rejectTransfer` | No | No | Receiver | Receiver | Receiver | No | No |
| `BatchManager.flagBatch` / `resolveFlag` / `resolveRejected` | Yes | No | No | No | No | No | No |
| `BatchManager.dispenseUnits` | No | No | No | No | Holder | No | No |
| `BatchManager.recallBatch` | Yes | Own batch | No | No | No | No | No |
| `BatchManager.acknowledgeRecall` | Yes | Yes | Yes | Yes | Yes | No | No |
| `BatchManager.markExpired` | Yes | Yes | Yes | Yes | Yes | Any caller | Yes |
| `BatchManager.verifyBatch` / `verifyUnit` | Free view | Free view | Free view | Free view | Free view | Free view | Free view |
| `ColdChainMonitor.registerSensor` / `revokeSensor` | Yes | Own org | Own org | Own org | Own org | No | No |
| `ColdChainMonitor.logTemperature` | Yes | Handler/Recv | Handler/Recv | Handler/Recv | Handler/Recv | No | Org-scoped |
| `*.pause()` / `*.unpause()` | Yes | No | No | No | No | No | No |

*(Full portal-route matrix in [`docs/ROLE_MATRIX.md`](docs/ROLE_MATRIX.md).)*

</details>

---

## 6. Technology Stack and Repository Structure

### Technology Stack (Pinned Versions)

| Layer | Technologies & Libraries |
|---|---|
| **Blockchain & Smart Contracts** | Solidity `0.8.24` (`evmVersion: cancun`, optimizer `200` runs) [1], OpenZeppelin Contracts `v5.1.0` (`AccessControl`, `Pausable`, `ReentrancyGuard`, `ERC721`, `MerkleProof`) [2], Hardhat `2.22.15` [11], `@nomicfoundation/hardhat-toolbox` `5.0.0`, TypeChain (ethers v6 target), `ethers` `6.13.4` |
| **Backend & Database** | Node.js, TypeScript `5.6.3`, Express `4.21.1`, Prisma ORM `5.22.0`, PostgreSQL `16` (`docker-compose.yml` + `embedded-postgres` dev/test fallback), `ws` `8.18.0` WebSocket Server, `zod` `3.23.8`, `helmet` `8.0.0`, `multer` `1.4.5`, `cors` `2.8.5` |
| **Frontend Web Application** | React `18.3.1`, Vite `5.4.11`, TypeScript `5.6.3`, TailwindCSS `3.4.15`, Radix UI / shadcn primitives, Framer Motion `11.11.17`, Recharts `2.13.3`, Lucide React `0.460.0`, `ethers` `6.13.4`, WalletConnect (`@walletconnect/ethereum-provider` `2.17.1`), React Router `6.28.0`, TanStack Query `5.60.5`, Zustand `5.0.1`, React-Leaflet `4.2.1` + Leaflet `1.9.4`, `qrcode.react` `4.1.0`, `html5-qrcode` `2.3.8`, `jsPDF` `2.5.2` + `jspdf-autotable` `3.8.4`, `canvas-confetti` `1.9.3`, self-hosted `@fontsource/inter` `5.3.1` |
| **Storage & IPFS** | Pinata IPFS API (`PINATA_JWT`) [3] + deterministic SHA-256 **DEV MODE** local content-hash store (`backend/local-ipfs/`, or `/tmp/pharmachain-local-ipfs` on Vercel) |
| **Testing & Verification** | Chai `4.4.1`, `solidity-coverage` `0.8.13`, `hardhat-gas-reporter` `1.0.10`, `hardhat-contract-sizer` `2.10.0`, Vitest `5.1.2`, Supertest `7.3.2`, Playwright `1.65.2`, ESLint `9.15.0`, Prettier `3.3.3` (+ `prettier-plugin-solidity`) |

<details>
<summary><strong>View Complete Annotated Repository Structure</strong></summary>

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
│   ├── scripts/vercel-build.js         # Prisma generate + optional DB schema push + TypeScript build
│   ├── src/
│   │   ├── index.ts / app.ts / config.ts / db.ts / modulePaths.ts
│   │   ├── blockchain/provider.ts      # Typed TypeChain contract instances over ethers v6 JsonRpcProvider
│   │   ├── blockchain/indexer.ts       # Restart-safe, reorg-aware block poller & Prisma state mirror
│   │   ├── services/ipfs.ts            # Pinata JWT pinning + DEV MODE SHA-256 local store
│   │   ├── services/websocket.ts       # Real-time WebSocket broadcast hub (/ws)
│   │   ├── services/demoService.ts     # Real-transaction scenario runner (Hardhat 31337 + Sepolia env support)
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
├── vercel.json                         # Vercel Services configuration (Express backend + Vite frontend)
├── docker-compose.yml                  # PostgreSQL 16 container configuration
├── hardhat.config.ts                   # Solidity 0.8.24, optimizer, contract-sizer, gas-reporter, TypeChain config
└── .env.example                        # Environment variable template (zero hardcoded secrets)
```

</details>

---

## 7. System Architecture

PharmaChain follows an event-sourced **CQRS (Command Query Responsibility Segregation)** pattern: all authoritative writes go directly to the Ethereum smart contracts, while the backend indexes emitted logs into PostgreSQL and pushes real-time updates to connected clients via WebSocket.

### 7.1 High-Level System Architecture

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

### 7.2 CQRS Event-Sourced Data Flow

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

### 7.3 End-to-End Batch Journey Sequence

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

### 7.4 Modular Design Justification: Why `ColdChainMonitor` Is a Separate Contract

1. **EIP-170 24 KiB Bytecode Limit**: With Solidity `0.8.24` (`optimizer: 200 runs`), `BatchManager.sol` compiles to **`22.831 KiB`** deployed bytecode (`23.776 KiB` initcode) and `ColdChainMonitor.sol` compiles to **`7.684 KiB`** (`8.078 KiB` initcode). Combining telemetry storage, sensor lifecycle management, and ERC-721 custody/Merkle dispensing into one contract would exceed ~30 KiB and breach Ethereum's `24,576`-byte EIP-170 limit [6].
2. **Separation of Concerns & Least-Privilege Coupling**: `BatchManager` handles exclusively ERC-721 ownership, the 12-state transition bitmask, two-step custody handshakes, Merkle unit dispensing, recall, and expiry. `ColdChainMonitor` owns IoT sensor registration/revocation, timestamp-drift validation, and telemetry logs, communicating with `BatchManager` solely through read-only `IBatchManager` views (`batchExists`, `getBatchOwnerAndPending`, `getTempBounds`) and a single restricted callback `flagBatchFromMonitor()` (`msg.sender == coldChainMonitor`).
3. **Independent Circuit Breaking & Future Upgradability**: Regulators can pause telemetry via `ColdChainMonitor.pause()` without freezing emergency recalls or custody resolution in `BatchManager`, and can upgrade to an EIP-712 [12] hardware-attested sensor module in production via `BatchManager.setColdChainMonitor(newMonitor)` without migrating ERC-721 batch tokens or provenance history.

---

## 8. Smart Contract Architecture

All four contracts are compiled with `solc 0.8.24` (`evmVersion: cancun`, optimizer `200` runs) using centralized custom errors ([`PharmaErrors.sol`](contracts/libraries/PharmaErrors.sol)) and slot-packed structs ([`PharmaTypes.sol`](contracts/libraries/PharmaTypes.sol)).

### Deployed Contract Sizes (`hardhat-contract-sizer`)

| Contract | Deployed Size (KiB) | Initcode Size (KiB) | Within EIP-170 (24 KiB) | Inheritance |
|---|---:|---:|:---:|---|
| [`RoleRegistry.sol`](contracts/RoleRegistry.sol) | `9.697` | `11.567` | PASS | `AccessControl`, `Pausable` |
| [`DrugRegistry.sol`](contracts/DrugRegistry.sol) | `7.226` | `7.426` | PASS | `Pausable` |
| [`BatchManager.sol`](contracts/BatchManager.sol) | `22.831` | `23.776` | PASS | `ERC721`, `Pausable`, `ReentrancyGuard` |
| [`ColdChainMonitor.sol`](contracts/ColdChainMonitor.sol) | `7.684` | `8.078` | PASS | `Pausable`, `ReentrancyGuard` |

### 1. `RoleRegistry.sol`
- Manages 5 roles (`Admin`, `Manufacturer`, `Distributor`, `Wholesaler`, `Pharmacy`) and 4 active statuses (`Pending`, `Approved`, `Rejected`, `Revoked`).
- Supports direct admin onboarding (`registerParticipant`) and self-service registration (`requestRegistration`, which rejects `None`/`Admin` and blocks duplicate pending/approved requests while letting rejected wallets re-apply cleanly without duplicating array slots).
- `approveParticipant`, `rejectParticipant`, and `revokeParticipant` synchronize OpenZeppelin `AccessControl` role grants (`REGULATOR_ROLE`, `MANUFACTURER_ROLE`, `DISTRIBUTOR_ROLE`, `WHOLESALER_ROLE`, `PHARMACY_ROLE`). Admin self-revocation is explicitly blocked.

### 2. `DrugRegistry.sol`
- Allows only approved Manufacturers to register canonical drug formulations (`name`, `genericName`, `dosageForm`, `strength`, `storageConditions`, `approvalNo`, `atcCode`).
- Prevents duplicate regulatory approvals via `_approvalNoUsed[keccak256(bytes(approvalNo))]`, reverting with `DuplicateApprovalNumber`.
- Supports `setDrugActive(drugId, active)` by the Admin or owning Manufacturer to retire formulations from future batch minting without invalidating historical batches.

### 3. `BatchManager.sol` (ERC-721)
- Mints one ERC-721 token per batch (`tokenId == batchId`) to the calling approved Manufacturer, storing `quantity`, `remainingQuantity`, `minTemp`, `maxTemp`, `certificateCID`, and `unitsMerkleRoot` in a packed `Batch` struct.
- Overrides `_update()` to block raw ERC-721 `transferFrom` / `safeTransferFrom` calls (`DirectTransferNotAllowed`), enforcing two-step custody handshakes (`initiateTransfer`, `acceptTransfer`, `rejectTransfer`, `cancelTransfer`) and explicit 12-state transitions (`isTransitionAllowed`).
- Verifies double-hashed unit Merkle proofs in `dispenseUnits()` and `verifyUnit()`, handles regulatory/manufacturer recalls (`recallBatch`, `acknowledgeRecall`), enforces expiry (`markExpired` + timestamp checks), and exposes zero-gas public `verifyBatch()` and paginated `getBatchHistory()`.

### 4. `ColdChainMonitor.sol`
- Manages IoT sensor wallets (`registerSensor`, `revokeSensor`) scoped to an approved owning organization (`ownerOrg`).
- Records temperature (`int16` scaled $\times 10$, e.g. `4.2°C = 42`, `-20.0°C = -200`) and GPS coordinates (`int32` scaled $\times 10^6$) in `logTemperature()`.
- Authorizes only the batch's `currentOwner`, `pendingReceiver`, `Admin`, or an active org-scoped sensor belonging to one of those approved organizations.
- Rejects readings outside `block.timestamp - 900 <= readingTimestamp <= block.timestamp + 300` (`InvalidTimestamp`) and automatically emits `TemperatureBreach` + calls `batchManager.flagBatchFromMonitor()` on out-of-range readings.

<details>
<summary><strong>View Complete Smart Contract Event Catalog</strong></summary>

| Contract | Emitted Events |
|---|---|
| `RoleRegistry` | `ParticipantRegistered`, `RegistrationRequested`, `ParticipantApproved`, `ParticipantRejected`, `ParticipantRevoked` |
| `DrugRegistry` | `DrugRegistered`, `DrugStatusUpdated` |
| `BatchManager` | `ColdChainMonitorUpdated`, `BatchCreated`, `QualityApproved`, `TransferInitiated`, `TransferCancelled`, `TransferAccepted`, `TransferRejected`, `BatchFlagged`, `FlagResolved`, `RejectedResolved`, `UnitsDispensed`, `BatchRecalled`, `RecallAcknowledged`, `BatchExpired`, `BatchStatusChanged` |
| `ColdChainMonitor` | `SensorRegistered`, `SensorRevoked`, `TemperatureLogged`, `TemperatureBreach` |

</details>

---

## 9. Core Blockchain Features

### ERC-721 Batch Tokenization & Two-Step Custody Transfer
- Each batch is minted as a unique ERC-721 token (`tokenId == batchId`) while unit counts (`quantity`, `remainingQuantity`) are stored as compact `uint32` fields.
- Direct ERC-721 transfers are disabled via `_update()`. Custody moves exclusively through `initiateTransfer(batchId, to)` → `acceptTransfer(batchId)` (or `rejectTransfer(batchId, reason)` by receiver / `cancelTransfer(batchId)` by sender before acceptance).
- `_expectedNextRole()` enforces strict supply-chain order: `Manufacturer → Distributor → Wholesaler → Pharmacy`, re-validating approval, recall, flag, and expiry status at acceptance time.

### Explicit 12-State Batch State Machine

Encoded as a bitmask in `BatchManager.isTransitionAllowed(from, to)` (`BatchManager.sol` L167–L202):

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

<details>
<summary><strong>View Complete State-Transition Table (All 12 States)</strong></summary>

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

</details>

### Merkle Tree Unit Serialization & Double-Dispense Prevention
- Each unit serial `s` in batch `b` is domain-separated and double-hashed (matching OpenZeppelin v5 `MerkleProof` to prevent 64-byte second-preimage attacks):
  ```solidity
  leaf(b, s) = keccak256(bytes.concat(keccak256(abi.encode(b, s))))
  ```
- Off-chain ([`shared/merkle.ts`](shared/merkle.ts)), leaves are sorted pairwise and hashed upward to derive `unitsMerkleRoot`, committed once at `createBatch()`.
- During `dispenseUnits(batchId, serials[], proofs[])`, the holding approved Pharmacy proves each serial's membership; `_dispensedUnits[batchId][leaf]` is checked (reverting `UnitAlreadyDispensed` if already used) and permanently set to `true`, decrementing `remainingQuantity`.
- Anyone can call free view `verifyUnit(batchId, serial, proof) -> (bool valid, bool dispensed)`.

### Cold-Chain Monitoring, Timestamp Validation, Recalls, Expiry & Public Verification
- **Cold-Chain & Timestamp Drift**: `ColdChainMonitor.logTemperature()` enforces `block.timestamp - 900 <= readingTimestamp <= block.timestamp + 300` (`InvalidTimestamp` outside `[-15m, +5m]`) and auto-flags batches on thermal excursions (`tempScaled < minTemp || tempScaled > maxTemp`).
- **Recall Enforcement**: `recallBatch(batchId, reason)` (Admin or original Manufacturer) works from *any* non-Recalled state (including `InTransit` and `Dispensed`), deletes pending transfers, permanently blocks transfer/dispense (`BatchIsRecalled`), and lets approved holders record non-duplicate compliance via `acknowledgeRecall(batchId)`.
- **Expiry Enforcement**: `markExpired(batchId)` is callable by **anyone** once `block.timestamp >= expiryDate`. Even before `markExpired()` is called, `approveQuality`, `initiateTransfer`, `acceptTransfer`, and `dispenseUnits` revert with `BatchAlreadyExpired`.
- **Zero-Wallet Public Verification**: `verifyBatch(batchId)` returns `(exists, authentic, owner, status, isExpired, isRecalled, expiryDate, historyLength)` at zero gas. Crucially, `authentic` verifies both `batch.mintedByApproved` **and live** `roleRegistry.isApprovedWithRole(batch.manufacturer, Manufacturer)` — immediately marking batches as `authentic = false` if a compromised manufacturer is revoked.
- **Gas Optimization**: 45+ custom errors (`PharmaErrors.sol`), single-slot packed `HistoryEntry` (`20B + 1B + 8B = 29B`), `calldata` parameters, and paginated array getters (`offset`, `limit`) to prevent unbounded read DoS.

---

## 10. On-Chain vs. Off-Chain Architecture

PharmaChain treats the **blockchain as the single canonical source of truth**. PostgreSQL acts purely as an indexed read-optimized mirror for search, multi-filter tables, KPI charts, audit exports, notifications, and off-chain consumer scan analytics.

### Responsibility Split

| Domain | On-Chain (Solidity Storage & Events) | Off-Chain (PostgreSQL + IPFS) |
|---|---|---|
| **Participants** | `RoleRegistry._participants[wallet]` + `AccessControl` roles | `Participant` table for search/filter; activity via `AuditLog` |
| **Drug Catalog** | `DrugRegistry._drugs[drugId]` + unique `approvalNo` hash | `Drug` table for text search & batch count rollups |
| **Batches** | `BatchManager` ERC-721, `Batch`, `PendingTransfer`, `HistoryEntry[]` | `Batch` & `BatchEvent` tables + verified `unitSerialsJson` manifest |
| **Unit Serials** | `bytes32 unitsMerkleRoot` + `_dispensedUnits[batchId][leaf]` | Serial list cached only after recomputed root matches on-chain root |
| **Quality CoAs** | `string certificateCID` (CID pointer only) | Binary PDF/JSON pinned on Pinata IPFS (or DEV MODE local hash store) |
| **Telemetry** | `ColdChainMonitor._tempLogs[batchId]` + `_sensors[wallet]` | `TempLog` table for charts, route maps, and breach alerts |
| **QR Scans** | Free `verifyBatch()` & `verifyUnit()` views | `ScanEvent` table recording scan verdicts & raising suspicious-scan alerts |
| **Indexer Cursor** | Canonical block numbers & block hashes | `IndexerState` (`lastProcessedBlock`, `lastBlockHash`, `deploymentAddress`) |

### PostgreSQL Entity-Relationship Diagram (Prisma Schema)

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

## 11. Backend Architecture

The backend ([`backend/`](backend/)) is a TypeScript Express 4 + Prisma 5 + PostgreSQL 16 service structured for both long-lived local/server execution and serverless Vercel Services deployment (`vercel.json`).

- **Restart-Safe & Reorg-Aware Event Indexer** ([`backend/src/blockchain/indexer.ts`](backend/src/blockchain/indexer.ts)):
  - Polls the Ethereum node every `1.5s` in bounded chunks of `2,000` blocks (`provider.getLogs`), persisting `(chainId, lastProcessedBlock, lastBlockHash, deploymentAddress)` in `IndexerState`.
  - **Restart Safety**: Compares stored `lastBlockHash` against canonical `provider.getBlock(lastProcessedBlock).hash` on startup and resumes at `lastProcessedBlock + 1` using idempotent composite keys (`@@unique([txHash, logIndex])`) — verified live across restarts (`lastProcessedBlock: 44 → 44`, `auditLogs: 64 → 64`, zero duplicates).
  - **Reorg / Redeploy Recovery**: Automatically detects chain resets, contract redeployments, or block-hash mismatches, wipes derived mirror tables inside a single Prisma transaction, and replays cleanly from `deployBlock` (fast testnet sync without scanning from genesis block `0`).
  - **Serverless Catch-Up**: On Vercel (`process.env.VERCEL`), performs a throttled on-demand `syncOnce()` on incoming `GET /api/*` requests.
- **IPFS Storage & DEV MODE Fallback** ([`backend/src/services/ipfs.ts`](backend/src/services/ipfs.ts)):
  - Pins multipart uploads (up to 10 MB) or JSON CoA documents directly to **Pinata IPFS** when `PINATA_JWT` is set.
  - When `PINATA_JWT` is unset, activates the clearly labeled **DEV MODE Local Content-Hash Store** (`backend/local-ipfs/`, or `/tmp/pharmachain-local-ipfs` on Vercel), generates deterministic SHA-256 CIDs (`bafydev...`), serves them at `GET /api/ipfs/:cid`, and exposes `isDevMode: true` so the UI displays a persistent amber warning banner.
- **Real-Time WebSocket Hub** ([`backend/src/services/websocket.ts`](backend/src/services/websocket.ts)):
  - Broadcasts unified JSON envelopes (`INDEXER_STATUS`, `CHAIN_EVENT`, `NOTIFICATION`, `ALERT`, `DEMO_PROGRESS`) over `ws://localhost:4000/ws`.

### REST API & WebSocket Endpoint Summary

| Category | Endpoints |
|---|---|
| **Health & Analytics** | `GET /api/health`, `GET /api/analytics` *(alias: `/api/stats/overview`)* |
| **Participants & Drugs** | `GET /api/participants`, `GET /api/participants/:wallet`, `GET /api/drugs` |
| **Batches & Serials** | `GET /api/batches`, `GET /api/batches/:batchId` *(with live on-chain `verifyBatch`)*, `GET /api/batches/:batchId/events`, `POST /api/batches/:batchId/serials` *(Merkle root verified)* |
| **Audit & Compliance** | `GET /api/events` *(alias: `/api/audit`)*, `GET /api/events/export.csv` *(alias: `/api/audit/export.csv`)* |
| **Alerts, Scans & Notifications** | `GET /api/alerts`, `POST /api/scans`, `GET /api/scans`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` |
| **IPFS Proxy** | `GET /api/ipfs/status`, `POST /api/ipfs/upload`, `GET /api/ipfs/:cid` |
| **Demo & IoT Runner** | `GET /api/demo/config`, `POST /api/demo/full-journey`, `POST /api/demo/cold-chain-breach`, `POST /api/demo/recall`, `POST /api/demo/counterfeit`, `POST /api/demo/iot-reading` |
| **WebSocket (`ws://localhost:4000/ws`)** | Broadcasts `INDEXER_STATUS`, `CHAIN_EVENT`, `NOTIFICATION`, `ALERT`, `DEMO_PROGRESS` |

*(Complete request/response schemas are documented in [`docs/API.md`](docs/API.md).)*

---

## 12. Frontend Architecture and Features

The React 18 + Vite + TypeScript frontend ([`frontend/`](frontend/)) provides dedicated role portals and zero-wallet public verification with a responsive fintech/health-tech UI.

- **Design System**: Glassmorphism cards (`rounded-2xl`), deep teal/blue primary palette, emerald success, amber warning, red danger, semantic CSS custom properties for **Light and Dark modes** ([`frontend/src/index.css`](frontend/src/index.css)), and self-hosted **Inter** typography (`@fontsource/inter`).
- **Wallet & Guard Architecture**:
  - Supports **MetaMask (EIP-1193)** [13], **WalletConnect v2**, and one-click local Hardhat role signers (on Chain `31337`), automatically detecting the wallet's live role from `RoleRegistry`.
  - **`RoleGuard.tsx`** protects `/admin/*`, `/manufacturer/*`, `/logistics/*`, and `/pharmacy/*` routes.
  - **Wrong-Network Guard** (`AppShell.tsx`) warns and triggers `wallet_switchEthereumChain` / `wallet_addEthereumChain` when MetaMask is on the wrong chain.
  - **IPFS DEV MODE Banner** (`AppShell.tsx`) clearly indicates when local content-hash storage is active.
- **Triple-Layer Real-Time Sync** ([`frontend/src/hooks/useRealtimeSync.ts`](frontend/src/hooks/useRealtimeSync.ts)): Combines WebSocket push (`/ws` in dev or when `VITE_WS_URL` is configured), direct ethers v6 `provider.on` contract log listeners, and an 8-second polling fallback to keep dashboards live without refreshes.
- **Reusable Core Primitives**: `StatusBadge` (all 12 batch states & 4 participant states), `BlockchainProofChip` (truncated hash + copy + explorer link), `TxModal` + `useTxStore` (`pending → confirming → confirmed / failed` with `canvas-confetti` and toasts), `DataTable` (search, sort, filter, pagination), `BatchTimeline`, `TempChart` (Recharts), `RouteMap` (React-Leaflet), `QRScanner` (`html5-qrcode`), `QRLabelModal` (`qrcode.react` + `jsPDF`), and consistent `StateViews` (skeletons, empty, error).

### Complete Application Portal Inventory (22+ Pages)

| # | Portal / Page | Route | Key Capabilities & Real On-Chain Actions |
|---:|---|---|---|
| 1 | **Landing** | `/` | Animated supply-chain hero, live chain/indexer KPIs, 4-step workflow, role cards, CTAs |
| 2 | **Verify Medicine** *(No Wallet)* | `/verify` | Camera/upload QR scanner or Batch ID + Unit Serial; green `AUTHENTIC` vs red `SUSPICIOUS`/`RECALLED`/`EXPIRED`; Merkle unit proof check; timeline; temp chart; route map; `POST /api/scans` |
| 3 | **Connect Wallet** | `/connect` | MetaMask, WalletConnect v2, local Hardhat role signers, role auto-redirect, on-chain `requestRegistration()` form |
| 4 | **Admin Overview** | `/admin` | KPI cards, Recharts (batches/month, participants by role, compliance breakdown), live activity feed |
| 5 | **Admin Participants** | `/admin/participants` | Pending requests queue, `approveParticipant`, `rejectParticipant`, `revokeParticipant`, direct `registerParticipant`, activity history modal |
| 6 | **Admin Batch Monitor** | `/admin/batches` | Status filters, slide-over Batch Details Drawer, `resolveFlag`, `resolveRejected`, one-click `recallBatch` |
| 7 | **Admin Alerts Center** | `/admin/alerts` | 4 real-time alert tabs: temperature breaches, expired/near-expiry (`markExpired`), suspicious scans, recalls & acknowledgements |
| 8 | **Admin Audit Log** | `/admin/audit` | Contract & event filterable immutable event table with **CSV** and **jsPDF** compliance report exports |
| 9 | **Manufacturer My Batches** | `/manufacturer` | Status chips, remaining quantity, expiry warnings, `approveQuality`, "Transfer to Distributor" modal |
| 10 | **Manufacturer Drug Catalog** | `/manufacturer/drugs` | `DrugRegistry.registerDrug` form (duplicate `approvalNo` blocked) + active toggle catalog |
| 11 | **Manufacturer Create Batch Wizard** | `/manufacturer/create-batch` | 3-step wizard: batch specs → CoA upload to IPFS → client-side unit serials & Merkle root → `createBatch` → printable single/bulk QR PDF |
| 12 | **Manufacturer Analytics** | `/manufacturer/analytics` | Monthly production trends, regional custody distribution chart, recall history |
| 13 | **Logistics Incoming Shipments** | `/logistics` | Pre-acceptance condition checklist + `acceptTransfer` / `rejectTransfer` |
| 14 | **Logistics Inventory** | `/logistics/inventory` | FEFO (First-Expired, First-Out) inventory table with cold-chain compliance badges |
| 15 | **Logistics Shipment Tracking** | `/logistics/tracking` | Interactive React-Leaflet route map, Recharts temperature chart, manual `logTemperature`, real on-chain IoT compliant/breach buttons |
| 16 | **Logistics Outgoing Transfers** | `/logistics/transfers` | Filtered next-role approved recipient selector, `initiateTransfer`, pending tracking & `cancelTransfer` |
| 17 | **Pharmacy Receive Stock** | `/pharmacy` | QR scan + mandatory read-only on-chain `verifyBatch` verification before calling `acceptTransfer` |
| 18 | **Pharmacy Inventory & Dispense** | `/pharmacy/inventory` | Low-stock & near-expiry banners; Merkle unit dispense modal checking on-chain `verifyUnit` before signing `dispenseUnits` |
| 19 | **Pharmacy Recall Notices** | `/pharmacy/recalls` | High-priority red recall banner with affected batches and on-chain `acknowledgeRecall` action |
| 20 | **Shared Batch Details** | `/batches/:batchId` | Full batch dossier: specs, CoA preview, unit serial dispense matrix, route map, temp chart, timeline, QR modal, role-contextual actions |
| 21 | **Notifications & Settings** | `/notifications`, `/settings` | Live notifications inbox (mark read / mark all read), wallet/role profile, network diagnostics, dark/light theme switcher |
| 22 | **Interactive Live Demo Studio** | `/demo` | One-click real-transaction scenarios: Full Journey (6+ txs), Cold-Chain Breach (`15.4°C` auto-flag), Class I Recall + Ack, Counterfeit Scan (`#999888`) |

---

## 13. Application Screenshots

All **31 screenshots** below were automatically captured during Playwright end-to-end verification (`npm run e2e`) against live local Hardhat transactions with **0 browser console errors**, and are stored in [`docs/screenshots/`](docs/screenshots/).

### Landing Page and Public Verification

| Landing Page (Light Mode) | Landing Page (Dark Mode) |
| :---: | :---: |
| ![Landing Page Light](docs/screenshots/01-landing-light.png) | ![Landing Page Dark](docs/screenshots/02-landing-dark.png) |
| *Hero flow, live blockchain KPI counters, 4-step workflow, and stakeholder role cards.* | *Dark-mode design tokens with persistent IPFS DEV MODE visibility banner.* |

| Public Verify — Authentic Batch #1 (Zero Wallet) | Public Verify — Counterfeit Batch #999999 |
| :---: | :---: |
| ![Verify Batch 1 Authentic](docs/screenshots/06-verify-batch1-authentic.png) | ![Verify Batch 999999 Counterfeit](docs/screenshots/07-verify-batch999999-counterfeit.png) |
| *Green `AUTHENTIC MEDICINE` verdict, Merkle unit leaf check, 2–8°C temp chart, Leaflet route map, and custody timeline.* | *Red `SUSPICIOUS / UNVERIFIED` verdict for non-existent Batch `#999999`, automatically raising a regulator alert.* |

| Connect Wallet — MetaMask Missing & Local Signers | Connect Wallet — Wrong-Network Guard |
| :---: | :---: |
| ![Connect Wallet MetaMask Missing](docs/screenshots/04-connect-metamask-missing.png) | ![Connect Wallet Wrong Network](docs/screenshots/05-connect-wrong-network.png) |
| *MetaMask, WalletConnect v2, and one-click Hardhat local role signers on `/connect`.* | *Wrong-network banner detecting Chain `1` and offering one-click switch to Chain `31337`.* |

---

### Admin / Regulator Dashboard

| RoleGuard Blocking Unauthenticated Access | Regulatory Oversight Overview (`/admin`) |
| :---: | :---: |
| ![RoleGuard Admin](docs/screenshots/03-role-guard-admin.png) | ![Admin Overview](docs/screenshots/10-admin-overview.png) |
| *`RoleGuard` safely blocks unauthenticated access to `/admin` without crashing.* | *KPI cards, monthly minting, role distribution, compliance donut, and live WebSocket event feed.* |

| Participant Registry & Licensing (`/admin/participants`) | Global Batch Monitor & Details Drawer (`/admin/batches`) |
| :---: | :---: |
| ![Admin Participants](docs/screenshots/11-admin-participants.png) | ![Admin Batch Monitor](docs/screenshots/12-admin-batches.png) |
| *Live on-chain approval of pending applicant (`Apex Regional Pharmacy`) and revocation controls.* | *Status-filtered global batch monitor with slide-over Batch Details Drawer and one-click recall.* |

| Regulatory Alerts Center (`/admin/alerts`) | Immutable Audit Log & Compliance Exports (`/admin/audit`) |
| :---: | :---: |
| ![Admin Alerts Center](docs/screenshots/13-admin-alerts.png) | ![Admin Audit Log](docs/screenshots/14-admin-audit.png) |
| *Tabbed alerts for temperature breaches, near-expiry/expired stock, suspicious scans, and recalls.* | *Searchable on-chain event log with tx proof chips and one-click CSV / jsPDF report export.* |

---

### Manufacturer Portal

| Manufactured Batches (`/manufacturer`) | Pharmaceutical Drug Registry (`/manufacturer/drugs`) |
| :---: | :---: |
| ![Manufacturer Batches](docs/screenshots/15-manufacturer-batches.png) | ![Manufacturer Drugs](docs/screenshots/16-manufacturer-drugs.png) |
| *Batch status chips, remaining unit counters, QA release, and transfer dispatch actions.* | *On-chain `DrugRegistry` formulation registration with duplicate `approvalNo` protection.* |

| Create Batch Wizard & Printable QR Labels (`/manufacturer/create-batch`) | Production & Distribution Analytics (`/manufacturer/analytics`) |
| :---: | :---: |
| ![Manufacturer Create Batch](docs/screenshots/17-manufacturer-create-batch.png) | ![Manufacturer Analytics](docs/screenshots/18-manufacturer-analytics.png) |
| *3-step IPFS CoA + client-side Merkle minting wizard generating single/bulk QR PDF labels.* | *Monthly production volume, regional custody breakdown, and recall compliance tracking.* |

---

### Distributor and Wholesaler Portals

| Incoming Shipments & Condition Checklist (`/logistics`) | Facility FEFO Inventory (`/logistics/inventory`) |
| :---: | :---: |
| ![Logistics Incoming](docs/screenshots/19-logistics-incoming.png) | ![Logistics Inventory](docs/screenshots/20-logistics-inventory.png) |
| *Two-step custody acceptance/rejection gated by pre-acceptance inspection checks.* | *First-Expired, First-Out (FEFO) inventory table with thermal range compliance badges.* |

| Live Shipment & Cold-Chain Tracking (`/logistics/tracking`) | Outgoing Custody Transfers (`/logistics/transfers`) |
| :---: | :---: |
| ![Logistics Tracking](docs/screenshots/21-logistics-tracking.png) | ![Logistics Transfers](docs/screenshots/22-logistics-transfers.png) |
| *Leaflet GPS route map, Recharts temperature chart, manual checkpoints, and real on-chain IoT pings.* | *Next-role filtered recipient selector for `initiateTransfer` and pending transfer cancellation.* |

---

### Pharmacy / Hospital Portal

| Receive & Verify Pharmacy Stock (`/pharmacy`) | Pharmacy Inventory & Merkle Dispensing (`/pharmacy/inventory`) |
| :---: | :---: |
| ![Pharmacy Receive](docs/screenshots/23-pharmacy-receive.png) | ![Pharmacy Inventory Dispense](docs/screenshots/24-pharmacy-inventory-dispense.png) |
| *QR verification against `BatchManager.verifyBatch` before accepting custody on-chain.* | *Merkle-verified unit dispensing with double-dispense prevention and confirmation confetti.* |

| Pharmacy Recall Notices (`/pharmacy/recalls`) |
| :---: |
| ![Pharmacy Recalls](docs/screenshots/25-pharmacy-recalls.png) |
| *Highlighted regulatory recall alerts with affected batches and on-chain `acknowledgeRecall` confirmation.* |

---

### Batch Details and Tracking

| Shared Batch Details Dossier (`/batches/:batchId`) |
| :---: |
| ![Batch Details](docs/screenshots/26-batch-details.png) |
| *Reusable cross-role dossier displaying formulation metadata, IPFS CoA, Merkle unit states, route map, temperature chart, and custody timeline.* |

---

### Notifications and Settings

| Real-Time Notifications Inbox (`/notifications`) | Profile & System Settings (`/settings`) |
| :---: | :---: |
| ![Notifications](docs/screenshots/27-notifications.png) | ![Settings](docs/screenshots/28-settings.png) |
| *WebSocket-driven alerts for incoming shipments, recalls, breaches, and registration requests.* | *Connected wallet identity, Dark/Light theme toggle, RPC/WebSocket status, and active contract addresses.* |

---

### Interactive Demo Studio

| Full Supply-Chain Journey (6+ Real Txs) | Cold-Chain Breach (`15.4°C` Auto-Flag) |
| :---: | :---: |
| ![Demo Full Journey](docs/screenshots/29-demo-full-journey.png) | ![Demo Cold-Chain Breach](docs/screenshots/30-demo-breach.png) |
| *Executes real on-chain Mint → QA → Distributor + IoT → Wholesaler → Pharmacy → Merkle Dispense with tx hashes.* | *Dispatches a 2–8°C insulin batch and logs a `15.4°C` IoT reading that auto-flags the batch on-chain.* |

| Class I Regulatory Recall & Acknowledgement |
| :---: |
| ![Demo Recall](docs/screenshots/31-demo-recall.png) |
| *Executes on-chain `recallBatch()` followed by stakeholder `acknowledgeRecall()` with live progress confirmation.* |

---

### Mobile Responsive Views (390px Viewport)

| Mobile Landing Page (`390px`) | Mobile Public Verification (`390px`) |
| :---: | :---: |
| ![Mobile Landing](docs/screenshots/08-mobile-landing.png) | ![Mobile Verify](docs/screenshots/09-mobile-verify.png) |
| *Responsive collapsible drawer navigation and stacked hero/KPI layout.* | *Mobile-friendly QR verification verdict, expiry countdown, and provenance timeline.* |

---

## 14. Demo Orchestration and Setup

### Demo Video
- **Full End-to-End Walkthrough & Live Demo Video**: [Watch Demo Video on Google Drive](https://drive.google.com/file/d/1Rxil2ZwU1nOdgrTkd2cD4uWtRmx_kl9D/view?usp=sharing)

### One-Command Startup (`npm run dev:all`)
[`scripts/dev-all.ts`](scripts/dev-all.ts) boots the entire local stack in order:
1. Starts PostgreSQL 16 via `docker compose up -d postgres` (with automatic local `embedded-postgres` fallback on `127.0.0.1:5432` when Docker is absent) and runs `prisma db push`.
2. Launches the local Hardhat JSON-RPC node on `http://127.0.0.1:8545` (Chain ID `31337`).
3. Runs [`scripts/deploy-and-seed.ts`](scripts/deploy-and-seed.ts), writing live addresses, ABIs, demo accounts, and unit Merkle manifests to `shared/deployments.json` and `frontend/src/generated/deployments.json`.
4. Starts the Express backend + restart-safe indexer + WebSocket hub on `http://localhost:4000`.
5. Starts the Vite React frontend on `http://localhost:5173`.

### Seeded Initial Blockchain State (`scripts/deploy-and-seed.ts`)
- **Deterministic Localhost Contract Addresses (Hardhat `31337`)**:
  - `RoleRegistry`: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
  - `DrugRegistry`: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
  - `BatchManager`: `0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0`
  - `ColdChainMonitor`: `0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9`
- **Funded Demo Accounts**: Admin/Regulator — *FDA National Regulatory Authority* (`#0`), Manufacturer — *NovaBio Pharma Labs* (`#1`), Distributor — *ColdStream MedLogistics* (`#2`), Wholesaler — *MedLink National Wholesale* (`#3`), Pharmacy — *Metro Care Hospital Pharmacy* (`#4`), Consumer (`#5`), IoT Sensor — `IOT-REEFER-SENSOR-01` (`#6`), and Pending Applicant — *Apex Regional Pharmacy* (`#7`).
- **4 Seeded Drugs**: *Paracetamol 500mg*, *Amoxicillin 250mg*, *Insulin glargine 100IU/mL* (`2–8°C` cold chain), and *Azithromycin 500mg*.
- **4 Seeded Batches** *(verified against [`scripts/deploy-and-seed.ts`](scripts/deploy-and-seed.ts))*:
  - **Batch #1**: *Insulin glargine 100IU/mL* (`2–8°C`, 20 units) — completed full Manufacturer → Distributor → Wholesaler → Pharmacy journey with 4 compliant IoT checkpoints (`4.2°C`, `4.7°C`, `5.1°C`, `3.9°C`) and 4/20 units dispensed (`PartiallyDispensed`).
  - **Batch #2**: *Paracetamol 500mg* (`15–25°C`, 50 units) — `InTransit` from Manufacturer to Distributor (with `21.2°C` checkpoint — ready for Incoming Shipments acceptance).
  - **Batch #3**: *Amoxicillin 250mg* (`15–25°C`, 30 units) — `ReceivedByDistributor` (ready for FEFO inventory & transfer to Wholesaler).
  - **Batch #4**: *Azithromycin 500mg* (`15–30°C`, 25 units) — `QualityApproved` at Manufacturer (ready for dispatch to Distributor).

### CLI Utilities
- `npm run demo:cli` ([`scripts/demo-cli.ts`](scripts/demo-cli.ts)): Runs the full supply-chain journey, cold-chain breach, recall + acknowledgement, and counterfeit scan as real transactions from the terminal.
- `npm run sensor:sim` ([`scripts/iot-sensor.ts`](scripts/iot-sensor.ts)): Sends a real on-chain `ColdChainMonitor.logTemperature` reading from the registered IoT sensor key (configurable via `BATCH_ID`, `TEMP_C`, `LOCATION`).

---

## 15. Installation and Execution Guide

### Prerequisites

| Tool | Minimum Version | Purpose |
|---|---|---|
| Node.js | v20.x or v22.x | Hardhat, Backend Express API, Vite React Frontend |
| npm | v10+ | Dependency installation & workspace scripts |
| Docker & Docker Compose *(optional)* | v24+ / Compose v2+ | PostgreSQL 16 container (local `embedded-postgres` fallback included) |
| MetaMask *(optional)* | Latest browser extension | Web3 wallet signing (local Hardhat signers built into `/connect`) |

### Step 1: Clone & Install Dependencies

```bash
git clone https://github.com/AB111122/Blockchain-Based-Pharmaceutical-Supply-Chain.git
cd Blockchain-Based-Pharmaceutical-Supply-Chain

npm install
npm --prefix backend install
npm --prefix frontend install
```

### Step 2: Configure Environment Variables

Copy `.env.example` (never commit real secrets or private keys to `.env`):

```bash
cp .env.example .env
cp .env.example backend/.env
```

Key variables in [`.env.example`](.env.example):
- `RPC_URL` / `CHAIN_ID` (`http://127.0.0.1:8545` / `31337` locally; or Sepolia RPC / `11155111`)
- `DATABASE_URL` (`postgresql://pharmachain:pharmachain_dev@localhost:5432/pharmachain?schema=public`)
- `PINATA_JWT` *(leave empty to use the labeled DEV MODE local content-hash store)*
- `VITE_API_URL` / `VITE_WS_URL` *(leave empty for same-origin Vercel Services rewrites & Vite dev proxy)*
- `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, `DEMO_MNEMONIC` *(optional, for live Sepolia deployment & demo signing)*

### Step 3: Compile Contracts & Launch Everything (Recommended)

```bash
npm run compile
npm run dev:all
```

Once running:
- **Frontend Web App**: `http://localhost:5173`
- **Public Medicine Verification (No Wallet)**: `http://localhost:5173/verify`
- **Live Demo Studio**: `http://localhost:5173/demo`
- **Backend API Health**: `http://localhost:4000/api/health`
- **Hardhat Local RPC**: `http://127.0.0.1:8545` (Chain ID `31337`)

<details>
<summary><strong>Manual Step-by-Step Execution, MetaMask Setup & Cloud Deployment</strong></summary>

#### Manual Multi-Terminal Startup
```bash
# Terminal 1 — PostgreSQL (Docker) & Prisma schema
docker compose up -d postgres
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:push

# Terminal 2 — Local Hardhat EVM Node
npm run node

# Terminal 3 — Compile, Deploy & Seed Contracts
npm run compile
npm run deploy:local

# Terminal 4 — Backend API + Event Indexer + WebSocket Hub
npm run dev:backend

# Terminal 5 — Frontend Vite Dev Server
npm run dev:frontend
```

#### Connecting MetaMask to Local Hardhat
1. Open MetaMask → **Add a network manually**:
   - **Network Name**: `Hardhat Localhost 31337`
   - **New RPC URL**: `http://127.0.0.1:8545`
   - **Chain ID**: `31337`
   - **Currency Symbol**: `ETH`
2. Or use the built-in **Local Hardhat Role Signers** on `/connect` to sign real local transactions without manually importing private keys.

#### Sepolia Testnet & Vercel Services Deployment
- Configure `SEPOLIA_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and optional `DEMO_MNEMONIC` in `.env`, then run `npm run deploy:sepolia`.
- [`vercel.json`](vercel.json) configures **Vercel Services** (`backend` Express on `/api/(.*)` and `frontend` Vite SPA on `/(.*)`). Attach a hosted PostgreSQL database (`DATABASE_URL`) and Sepolia RPC env vars in Vercel Project Settings to run all dynamic endpoints in the cloud.

</details>

---

## 16. Testing and Verification

### 16.1 Smart Contract Coverage (`npx hardhat coverage` — **24 / 24 Passing**)

| Contract | % Statements | % Branches | % Functions | % Lines | Uncovered Lines |
|---|---:|---:|---:|---:|---|
| `BatchManager.sol` | **100.00%** | **97.50%** | **100.00%** | **99.33%** | `386`, `863` *(defensive unreachable guards)* |
| `ColdChainMonitor.sol` | **100.00%** | **97.30%** | **100.00%** | **100.00%** | — |
| `DrugRegistry.sol` | **100.00%** | **95.45%** | **100.00%** | **100.00%** | — |
| `RoleRegistry.sol` | **100.00%** | **98.00%** | **100.00%** | **99.03%** | `340` *(defensive unreachable guard)* |
| **Total (All Contracts)** | **100.00%** | **97.39%** | **100.00%** | **99.44%** | *(Exceeds >90% target on every contract)* |

### 16.2 Critical Security Invariants Proven by Dedicated Tests

| Invariant Verified | Contract Enforcement | Automated Test Proof |
|---|---|---|
| Serial can never be dispensed twice | `BatchManager.dispenseUnits` (`_dispensedUnits[batchId][leaf]` → `UnitAlreadyDispensed`, L576–L579) | `BatchManager.test.ts` — *"enforces Merkle proof unit verification, prevents double dispense, and transitions to Dispensed"* |
| `markExpired` callable by anyone; transfer & dispense revert on expired batches | `BatchManager.markExpired` (L643–L652); expiry checks in `initiateTransfer`, `acceptTransfer`, `dispenseUnits` | `BatchManager.test.ts` (unprivileged `other` calls `markExpired`) & `EdgeBranches.test.ts` (`BatchAlreadyExpired` reverts) |
| Recall acknowledgement tracking & duplicate block | `BatchManager.acknowledgeRecall` (L624–L640) | `BatchManager.test.ts` — *"handles Flagged state resolution (resume & recall), recall acknowledgements, and expiry"* |
| Sender cancels transfer before acceptance | `BatchManager.cancelTransfer` (L358–L374) | `BatchManager.test.ts` — *"enforces explicit state transition table, quality approval, custody cancel/reject/resolve"* |
| `logTemperature` rejects timestamp drift | `ColdChainMonitor.logTemperature` (`[-900s, +300s]` → `InvalidTimestamp`, L149–L154) | `ColdChainMonitor.test.ts` — *"logs valid temperature checkpoints, rejects drift/unauthorized callers, and auto-flags breaches"* |
| Recalled batches cannot be transferred or dispensed | `BatchManager.recallBatch`, `initiateTransfer`, `acceptTransfer`, `dispenseUnits` (`BatchIsRecalled`) | `EdgeBranches.test.ts` (both `initiateTransfer` and `dispenseUnits` revert `BatchIsRecalled`) |
| Only approved manufacturers mint; revoked minter reported `authentic: false` | `BatchManager.createBatch` (L205–L215) & `verifyBatch` live check (L713–L718) | `BatchManager.test.ts` — *"restricts minting to approved manufacturers and reports revoked minter as not authentic in verifyBatch"* |

### 16.3 Gas Consumption Report (`REPORT_GAS=true npx hardhat test`, `solc 0.8.24`, 200 runs)

<details>
<summary><strong>View Method Execution Gas & Contract Deployment Gas Tables</strong></summary>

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

</details>

### 16.4 Full Verification Suite Summary

| Verification Suite | Command | Result |
|---|---|---|
| Smart Contract Unit & Integration Tests | `npx hardhat test` | **PASS** — `24 / 24` passing |
| Smart Contract Coverage | `npx hardhat coverage` | **PASS** — `100%` Stmts / `97.39%` Branch / `100%` Funcs / `99.44%` Lines |
| Backend REST + WebSocket Tests | `npm --prefix backend test` | **PASS** — `10 / 10` passing (Supertest + `ws` + `embedded-postgres`) |
| Full Monorepo Build & TypeChain Sync | `npm run build:all` | **PASS** — Contracts + 82 TypeChain typings + Backend `tsc` + Frontend `vite build` |
| Static Analysis / Linting | `npm run lint` | **PASS** — `0` errors, `0` warnings across root, backend, and frontend |
| Headless Browser E2E Suite | `npm run e2e` | **PASS** — All 23 routes, real role txs, Admin Drawer, `/demo` scenarios, Mobile `390px`, `0` console errors, `31` screenshots in `docs/screenshots/` |

---

## 17. Security Analysis and Threat Model

A full adversarial analysis is documented in [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md). Below is the consolidated threat-to-mitigation matrix:

| # | Threat Category | Target Contracts | Implemented On-Chain & Off-Chain Mitigations | Production Hardening |
|---:|---|---|---|---|
| 1 | **Counterfeit Medicine Injection** | `DrugRegistry`, `BatchManager` | Manufacturer role check (`createBatch`), unique `approvalNo`, double-hashed `unitsMerkleRoot`, `_dispensedUnits` double-dispense lock, real-time suspicious scan alerts | Pair printed QR with tamper-evident NFC/HSM seals |
| 2 | **Transaction & Telemetry Replay** | `BatchManager`, `ColdChainMonitor` | Account nonces and EIP-155 [14], strict bitmask transitions, deleted `_pendingTransfers`, consumed Merkle leaves, `[-900s, +300s]` timestamp drift check | Monotonic per-sensor sequence counters |
| 3 | **Unauthorized Custody / Workflow Bypass** | `BatchManager` | `_update()` blocks raw ERC-721 `transferFrom`, `_expectedNextRole()` enforces `Mfg → Dist → Whl → Phm`, two-step handshake, hard guards on `Expired`/`Recalled`/`Flagged` | Regulatory anomaly alerts over audit stream |
| 4 | **Front-Running & Race Conditions** | All 4 contracts | `recallBatch()` allowed from *any* non-Recalled state (incl. `InTransit` & `Dispensed`), live receiver re-check in `acceptTransfer()`, `ReentrancyGuard`, `Pausable` | Private RPC / Flashbots Protect for emergency recalls |
| 5 | **Role-Key Compromise** | `RoleRegistry`, `BatchManager` | Instant `revokeParticipant()`, live manufacturer check inside `verifyBatch()`, admin self-revocation guard, multi-admin support | Gnosis Safe multi-sig + Timelock for `DEFAULT_ADMIN_ROLE` |
| 6 | **IoT Sensor Spoofing** | `ColdChainMonitor`, `BatchManager` | Explicit sensor registry, custody-scoped authorization (`currentOwner`/`pendingReceiver`/`Admin`), instant `revokeSensor()` | Hardware secure element (`ATECC608A`/TPM) + EIP-712 [12] attestations |
| 7 | **Merkle Second-Preimage & Read DoS** | All 4 contracts | Double-hashed `batchId`-bound leaves, paginated getters (`offset`, `limit`), single-slot packed `HistoryEntry` | Off-chain chunking for large dispense arrays |

---

## 18. Known Limitations

To maintain clear engineering transparency between local demonstration capabilities and production deployment requirements (see [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md)):

1. **Simulated IoT Sensors**: Telemetry checkpoints are signed by a software-held sensor wallet (`scripts/iot-sensor.ts` or `/logistics/tracking`) rather than physical hardware-attested silicon. Production requires BLE/LoRaWAN cold-chain loggers with secure elements (`ATECC608A` / TPM 2.0) signing EIP-712 payloads.
2. **Local-Only Default Blockchain (`31337`)**: `npm run dev:all` runs an ephemeral local Hardhat node with pre-funded demo signers. Cloud/production deployments use Sepolia (`npm run deploy:sepolia`) or an Ethereum Layer-2 rollup behind a multisig regulator wallet and require attaching hosted PostgreSQL (`DATABASE_URL`) and live RPC env vars.
3. **Pinata IPFS Fallback (`DEV MODE`)**: When `PINATA_JWT` is unset, Certificates of Analysis persist to local disk (`backend/local-ipfs/` or `/tmp` on serverless) with deterministic SHA-256 CIDs and a visible UI warning banner. Production configures `PINATA_JWT` (or a Filecoin/Web3.Storage pinning cluster).
4. **Off-Chain Unit Serial Convenience Manifest**: On-chain storage commits only the $O(1)$ Merkle root and consumed leaf flags; the human-readable serial list is cached in PostgreSQL after Merkle-root verification. Production can pin an encrypted serial manifest alongside the CoA CID on IPFS.
5. **Embedded PostgreSQL Fallback**: `scripts/dev-all.ts` falls back to `embedded-postgres` when Docker is absent; production runs managed PostgreSQL 16 (e.g., Neon, RDS, or Cloud SQL) with TLS, automated backups, and read replicas.

---

## 19. Future Scope

1. **Hardware IoT Sensor Attestation**: Deploying physical BLE/LoRaWAN temperature loggers with embedded secure elements (`ATECC608A` / TPM) signing EIP-712 [12] attestations directly from refrigerated containers, swappable into `BatchManager` via `setColdChainMonitor()`.
2. **Zero-Knowledge Proofs (zk-SNARKs)**: Allowing wholesalers and pharmacies to prove batch provenance, regulatory licensing, and thermal compliance without exposing commercial volumes, trading partners, or pricing on a public ledger.
3. **Ethereum Layer-2 Rollup Deployment**: Deploying PharmaChain to Arbitrum, Optimism, Base, or Polygon zkEVM to cut per-transaction gas costs by >95% while inheriting Ethereum L1 security and finality.
4. **Government Drug-Database Integration**: Bridging `RoleRegistry` and `DrugRegistry` via decentralized oracles (e.g., Chainlink Functions) with FDA OpenFDA / DSCSA, EMA EudraGMDP, and WHO GS1 GTIN registries for automated license and NDC/ATC verification.

---

## 20. Conclusion

PharmaChain demonstrates that cryptographic pharmaceutical traceability can be both **gas-efficient** and **accessible to everyday patients**. By combining non-bypassable ERC-721 batch custody, $O(1)$ Merkle unit serialization, automated cold-chain breach quarantine, restart-safe PostgreSQL indexing, and zero-wallet QR verification — verified with **100.00% statement / 99.44% line / 97.39% branch smart-contract coverage**, **10/10 backend integration tests**, and **zero-error Playwright E2E execution across 23 routes** — the platform provides an auditable, production-architected foundation for eliminating counterfeit and compromised medicines across the pharmaceutical supply chain.

---

## 21. Project Documentation and References

### Repository Documentation Suite (`docs/`)

| Document | Description |
|---|---|
| [`docs/FULL_PROJECT_WALKTHROUGH.md`](docs/FULL_PROJECT_WALKTHROUGH.md) | Complete 14-section master technical walkthrough |
| [`docs/README.md`](docs/README.md) | Setup, deployment, MetaMask localhost & CLI operations guide |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Mermaid system, data-flow, sequence & state-machine diagrams + contract split rationale |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) | On-chain vs. off-chain responsibility split & PostgreSQL ER diagram |
| [`docs/ROLE_MATRIX.md`](docs/ROLE_MATRIX.md) | Complete smart-contract & frontend route role-permission matrix |
| [`docs/CONTRACT_REFERENCE.md`](docs/CONTRACT_REFERENCE.md) | Function-level reference across all 4 Solidity contracts |
| [`docs/API.md`](docs/API.md) | Backend REST API & WebSocket protocol specification |
| [`docs/TEST_CASES.md`](docs/TEST_CASES.md) | Smart-contract & backend API test case breakdown & coverage report |
| [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) | 7-category security threat model & mitigation matrix |
| [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) | Transparent local boundaries & production hardening path |
| [`docs/PROJECT_REPORT.md`](docs/PROJECT_REPORT.md) | Academic project report chapter outline |
| [`docs/VIVA_SCRIPT.md`](docs/VIVA_SCRIPT.md) | 5-minute live demonstration & viva script |

### Technical & Academic References

1. Solidity Team, *"Solidity Documentation."* https://docs.soliditylang.org
2. OpenZeppelin, *"OpenZeppelin Contracts 5.x Documentation."* https://docs.openzeppelin.com/contracts/5.x/
3. J. Benet, *"IPFS – Content addressed, versioned, P2P file system,"* arXiv:1407.3561, 2014. https://arxiv.org/abs/1407.3561
4. W. Entriken, D. Shirley, J. Evans, and N. Sachs, *"ERC-721: Non-Fungible Token Standard,"* 2018. https://eips.ethereum.org/EIPS/eip-721
5. R. C. Merkle, *"A digital signature based on a conventional encryption function,"* in *Advances in Cryptology – CRYPTO '87*, Springer, 1988, pp. 369–378.
6. V. Buterin, *"EIP-170: Contract code size limit,"* 2016. https://eips.ethereum.org/EIPS/eip-170
7. S. Nakamoto, *"Bitcoin: A peer-to-peer electronic cash system,"* 2008. https://bitcoin.org/bitcoin.pdf
8. V. Buterin, *"Ethereum Whitepaper,"* 2014. https://ethereum.org/whitepaper/
9. World Health Organization, *"Substandard and falsified medical products,"* Fact Sheet, Dec. 2024. https://www.who.int/news-room/fact-sheets/detail/substandard-and-falsified-medical-products
10. A. Musamih, K. Salah, R. Jayaraman, J. Arshad, M. Debe, Y. Al-Hammadi, and S. Ellahham, *"A blockchain-based approach for drug traceability in healthcare supply chain,"* *IEEE Access*, vol. 9, pp. 9728–9743, 2021. https://doi.org/10.1109/ACCESS.2021.3049920
11. Nomic Foundation, *"Hardhat Documentation."* https://hardhat.org/docs
12. R. Bloemen, L. Logvinov, and J. Evans, *"EIP-712: Typed structured data hashing and signing,"* 2017. https://eips.ethereum.org/EIPS/eip-712
13. *"EIP-1193: Ethereum Provider JavaScript API,"* 2018. https://eips.ethereum.org/EIPS/eip-1193
14. V. Buterin, *"EIP-155: Simple replay attack protection,"* 2016. https://eips.ethereum.org/EIPS/eip-155

---

## 22. Team Members

| S. No. | Name | Enrollment No. |
|---:|---|---|
| 1 | **Abdul Basit** | `02-2352322-016` |
| 2 | **Maham Imran** | `02-2352322-030` |
| 3 | **Affan Ahmed** | `02-2352322-045` |
| 4 | **Elaaf Khan** | `02-2352322-049` |

**Institution**: Bahria University — Department of Computer Science  
**Subject**: Blockchain  
**Submitted To**: Sir Ahsan Nadeem  
**Date**: December 2026
