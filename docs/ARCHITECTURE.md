# PharmaChain — System Architecture

## 1. High-Level System Architecture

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

## 2. Data Flow Architecture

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

## 3. End-to-End Batch Journey Sequence Diagram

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

## 4. Strict Batch Status State Machine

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

## 5. Modular Contract Split: Why `ColdChainMonitor` Is a Separate Contract

1. **EIP-170 24 KiB Bytecode Limit**: With Solidity `0.8.24` (`optimizer: 200 runs`), `BatchManager.sol` compiles to **`22.831 KiB`** deployed bytecode (`23.776 KiB` initcode) and `ColdChainMonitor.sol` compiles to **`7.684 KiB`** (`8.078 KiB` initcode). Combining cold-chain telemetry, IoT sensor management, and ERC-721 custody/Merkle dispensing into a single contract would exceed ~30 KiB and fail Ethereum's strict `24.576 KiB` (`24,576` bytes) EIP-170 contract size cap.
2. **Separation of Concerns & Least-Privilege Coupling**: `BatchManager` focuses exclusively on ERC-721 ownership, the 12-state lifecycle bitmask, two-step custody handshakes, Merkle unit dispensing, recall, and expiry. `ColdChainMonitor` owns IoT sensor registration/revocation, timestamp-drift enforcement (`[-900s, +300s]`), and telemetry storage, interacting with `BatchManager` solely through `IBatchManager` views (`batchExists`, `getBatchOwnerAndPending`, `getTempBounds`) and the single privileged callback `flagBatchFromMonitor()` (restricted via `msg.sender == coldChainMonitor`).
3. **Independent Circuit Breaking & Future Upgradability**: Regulators can pause telemetry via `ColdChainMonitor.pause()` without freezing emergency recalls or custody resolutions in `BatchManager`, and can upgrade to an EIP-712 hardware-attested sensor module in production by calling `BatchManager.setColdChainMonitor(newMonitor)` without migrating ERC-721 batch tokens or custody history.
