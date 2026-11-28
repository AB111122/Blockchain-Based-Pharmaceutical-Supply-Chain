# PharmaChain — On-Chain vs Off-Chain Data Model

## Architectural Principle: Blockchain as Source of Truth

All authoritative ownership, role licenses, drug approval uniqueness, batch lifecycle states, cold-chain compliance flags, unit dispense flags, recalls, and expiry locks live **on-chain**. PostgreSQL serves purely as an **indexed read-optimized mirror** for fast search, aggregation charts, audit exports, notifications, and off-chain consumer scan analytics.

## 1. Responsibility Split

| Domain | On-Chain (Solidity Storage & Events) | Off-Chain (PostgreSQL + IPFS) |
|---|---|---|
| **Participants** | `RoleRegistry._participants[wallet]` + OpenZeppelin `AccessControl` roles | `Participant` table for search/filter; activity history via `AuditLog` |
| **Drug Catalog** | `DrugRegistry._drugs[drugId]` + `_approvalNoUsed[keccak256(approvalNo)]` | `Drug` table indexed for text search & batch counts |
| **Medicine Batches** | `BatchManager` ERC-721 (`tokenId == batchId`), packed `Batch` struct, `PendingTransfer`, packed `HistoryEntry[]` | `Batch` & `BatchEvent` tables + optional off-chain `unitSerialsJson` manifest (validated against on-chain `unitsMerkleRoot`) |
| **Unit Serialization** | `bytes32 unitsMerkleRoot` + `_dispensedUnits[batchId][leaf]` mapping (O(1) storage!) | Full list of unit serial strings (for QR sheet printing and Pharmacy selection UX) |
| **Quality Certificates** | `string certificateCID` (only the immutable IPFS CID) | Binary PDF/JSON certificate pinned on Pinata IPFS (or DEV MODE local hash store) |
| **Cold-Chain Telemetry** | `ColdChainMonitor._tempLogs[batchId]` + `_sensors[wallet]` + auto-flag trigger | `TempLog` table for fast charting, breach alerts, and map rendering |
| **Consumer QR Scans** | Free `verifyBatch()` & `verifyUnit()` view calls (zero gas) | `ScanEvent` table recording every scan verdict & raising suspicious-scan alerts |
| **Indexer Cursor** | Canonical chain blocks & block hashes | `IndexerState` (`lastProcessedBlock`, `lastBlockHash`, `deploymentAddress`) for restart/reorg safety |

## 2. PostgreSQL Entity-Relationship Diagram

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
