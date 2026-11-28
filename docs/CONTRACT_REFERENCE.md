# PharmaChain — Smart Contract Function Reference

All contracts are compiled with **Solidity `0.8.24`** (`evmVersion: cancun`, optimizer enabled `200` runs), OpenZeppelin Contracts **v5.1**, custom errors only (`PharmaErrors.sol`), and verified well under the **24 KiB EIP-170 size limit**:

| Contract | Deployed Bytecode Size | Purpose |
|---|---:|---|
| `RoleRegistry.sol` | ~9.70 KiB | AccessControl, participant licensing, self-service registration, revocation |
| `DrugRegistry.sol` | ~7.23 KiB | Canonical drug catalog with unique `approvalNo` enforcement |
| `BatchManager.sol` | ~22.83 KiB | ERC-721 batch NFTs, strict bitmask state machine, custody handshake, Merkle unit dispensing, recall, expiry, verification |
| `ColdChainMonitor.sol` | ~7.68 KiB | IoT sensor registry, timestamp-bounded telemetry logging, auto-flag callback |

---

## 1. `RoleRegistry.sol`
- `registerParticipant(address wallet, string name, string licenseNo, ParticipantRole role, string location)` — Admin directly registers and approves a participant.
- `requestRegistration(string name, string licenseNo, ParticipantRole role, string location)` — Self-service registration request (`Manufacturer`, `Distributor`, `Wholesaler`, or `Pharmacy`).
- `approveParticipant(address wallet)` — Approves a `Pending` participant and grants its `AccessControl` role.
- `rejectParticipant(address wallet, string reason)` — Rejects a `Pending` request; wallet may re-apply later.
- `revokeParticipant(address wallet, string reason)` — Revokes an `Approved` participant and strips its role (blocks self-revocation).
- `pause()` / `unpause()` — Regulator emergency circuit breaker.
- Views: `isAdmin(wallet)`, `isApproved(wallet)`, `isApprovedWithRole(wallet, role)`, `getParticipantRole(wallet)`, `getParticipant(wallet)`, `getParticipantCount()`, `getParticipants(offset, limit)`.

## 2. `DrugRegistry.sol`
- `registerDrug(DrugInput input)` — Approved Manufacturer registers a drug (`name`, `genericName`, `dosageForm`, `strength`, `storageConditions`, `approvalNo`, `atcCode`). Reverts `DuplicateApprovalNumber` if `approvalNo` was already used.
- `setDrugActive(uint256 drugId, bool active)` — Admin or owning Manufacturer toggles drug availability for future batch minting.
- `pause()` / `unpause()` — Regulator emergency stop.
- Views: `drugExists(drugId)`, `isDrugActive(drugId)`, `getDrug(drugId)`, `getDrugCount()`, `getDrugsByManufacturer(manufacturer)`, `getDrugs(offset, limit)`.

## 3. `BatchManager.sol` (ERC-721)
- `setColdChainMonitor(address monitor)` — Admin wires `ColdChainMonitor` module.
- `isTransitionAllowed(BatchStatus from, BatchStatus to) -> bool` — Explicit bitmask state-machine lookup table.
- `createBatch(BatchInput input) -> uint256 batchId` — Approved Manufacturer mints ERC-721 token `tokenId == batchId` with `unitsMerkleRoot`, `certificateCID`, and `minTemp`/`maxTemp` (int16 scaled ×10). Status = `Manufactured`.
- `approveQuality(uint256 batchId, string updatedCertificateCID)` — Batch Manufacturer or Admin transitions `Manufactured → QualityApproved`.
- `initiateTransfer(uint256 batchId, address to)` — Current owner initiates two-step transfer to an approved next-role participant (`QualityApproved → InTransit`, `ReceivedByDistributor → InTransit`, `ReceivedByWholesaler → InTransit`).
- `cancelTransfer(uint256 batchId)` — Sender cancels unaccepted pending transfer, restoring pre-transit status.
- `acceptTransfer(uint256 batchId)` — Designated approved receiver accepts custody, executing internal ERC-721 transfer and transitioning to `ReceivedByDistributor` / `ReceivedByWholesaler` / `ReceivedByPharmacy`.
- `rejectTransfer(uint256 batchId, string reason)` — Designated receiver rejects delivery, placing batch into `Rejected` quarantine while custody stays with sender.
- `resolveRejected(uint256 batchId, bool resumeToPrevious, string reason)` — Admin either resumes a `Rejected` batch to its pre-transit status or escalates to `Recalled`.
- `flagBatch(uint256 batchId, string reason)` / `flagBatchFromMonitor(uint256 batchId, string reason)` — Flags batch for compliance/cold-chain excursion, preserving `preSideStateStatus` and halting transfers/dispensing.
- `resolveFlag(uint256 batchId, bool approveResume, string reason)` — Admin clears a `Flagged` batch back to `preSideStateStatus` or escalates to `Recalled`.
- `dispenseUnits(uint256 batchId, string[] serials, bytes32[][] proofs)` — Holding approved Pharmacy verifies Merkle proofs, marks each double-hashed unit leaf dispensed in `_dispensedUnits[batchId][leaf]`, decrements `remainingQuantity`, and transitions to `PartiallyDispensed` or `Dispensed`.
- `recallBatch(uint256 batchId, string reason)` — Admin or batch Manufacturer permanently recalls batch, clearing pending transfers and blocking future transfer/dispense.
- `acknowledgeRecall(uint256 batchId)` — Approved participant logs non-duplicate recall acknowledgement.
- `markExpired(uint256 batchId)` — Callable by anyone once `block.timestamp >= expiryDate`.
- Views: `verifyBatch(batchId)`, `verifyUnit(batchId, serial, proof)`, `computeUnitLeaf(batchId, serial)`, `getBatch(batchId)`, `getBatchHistory(batchId, offset, limit)`, `getPendingTransfer(batchId)`, `getBatchCount()`, `hasAcknowledgedRecall(batchId, holder)`, `getRecallAckCount(batchId)`.

## 4. `ColdChainMonitor.sol`
- `registerSensor(address sensor, string deviceId, address ownerOrg)` — Admin or approved org registers an IoT sensor address.
- `revokeSensor(address sensor)` — Admin or owning org deactivates a sensor.
- `logTemperature(uint256 batchId, int16 tempScaled, int32 latScaled, int32 lngScaled, string locationLabel, uint64 readingTimestamp)` — Current handler, pending receiver, Admin, or org-scoped active sensor logs telemetry. Enforces `MAX_PAST_DRIFT = 900s` and `MAX_FUTURE_DRIFT = 300s`. Auto-emits `TemperatureBreach` and flags `BatchManager` if outside `[minTemp, maxTemp]`.
- Views: `getSensor(sensor)`, `isActiveSensor(sensor)`, `getSensorCount()`, `getTemperatureLogCount(batchId)`, `getTemperatureLogs(batchId, offset, limit)`.
