# PharmaChain — Security Threat Model

This document analyzes the primary adversarial threats facing a blockchain-based pharmaceutical supply chain and maps each threat directly to its implemented smart-contract, cryptographic, and off-chain mitigations in PharmaChain.

---

## Threat 1: Counterfeit Medicine Injection

- **Attack Vector**: An attacker prints fake packaging with fabricated batch IDs, cloned serial numbers, or mints unauthorized tokens claiming to represent genuine drugs.
- **Impact**: Patients ingest ineffective or toxic counterfeit medicines.
- **Mitigations Implemented**:
  1. **Role-Gated Minting**: `BatchManager.createBatch()` checks `roleRegistry.isApprovedWithRole(msg.sender, ParticipantRole.Manufacturer)` and reverts with `Unauthorized` for any unapproved address.
  2. **Canonical Drug Binding**: Every batch must reference an active `drugId` in `DrugRegistry`, where duplicate `approvalNo` values are blocked (`DuplicateApprovalNumber`).
  3. **Unit-Level Merkle Commitments**: Each batch commits a double-hashed `unitsMerkleRoot` (`keccak256(bytes.concat(keccak256(abi.encode(batchId, serial))))`). Fabricated serial numbers fail `MerkleProof.verify` (`InvalidUnitProof`).
  4. **Double-Dispense Lock**: `_dispensedUnits[batchId][leaf]` permanently records dispensed serials, blocking cloned QR labels from being dispensed twice (`UnitAlreadyDispensed`).
  5. **Real-Time Suspicious Scan Alerts**: Public QR verification (`/verify`) checks `verifyBatch()` directly against the blockchain and logs any non-authentic scan to `POST /api/scans`, immediately notifying the Regulator via WebSocket.

---

## Threat 2: Transaction & Telemetry Replay Attacks

- **Attack Vector**: An adversary replays an old signed transfer, old dispense proof, or stale compliant temperature reading from an earlier compliant transit window to mask a later excursion.
- **Impact**: Forged custody transitions, double-dispensed units, or falsified cold-chain compliance.
- **Mitigations Implemented**:
  1. **EVM Nonce & Chain ID Protection**: Every state-changing transaction is protected by EIP-155 chain ID and per-account sequential nonces.
  2. **Monotonic State Machine & Consumed Pending Transfers**: `acceptTransfer()`, `rejectTransfer()`, and `cancelTransfer()` immediately `delete _pendingTransfers[batchId]` and enforce strict bitmask transitions (`isTransitionAllowed`), preventing replay of prior custody handshakes.
  3. **Consumed Merkle Leaves**: `_dispensedUnits[batchId][leaf] = true` ensures a valid Merkle proof can never be replayed.
  4. **Strict Timestamp Drift Bounds**: `ColdChainMonitor.logTemperature()` enforces `block.timestamp - 900 <= readingTimestamp <= block.timestamp + 300`, reverting stale or backdated readings with `InvalidTimestamp`.

---

## Threat 3: Unauthorized Custody Transfer & Workflow Bypass

- **Attack Vector**: A malicious holder attempts to bypass the two-step handshake via ERC-721 `transferFrom()`, skip roles (e.g., Manufacturer directly to Pharmacy), transfer recalled/expired/flagged stock, or hijack custody.
- **Impact**: Diversion of regulated medicines into gray/black markets or distribution of unsafe recalled/expired batches.
- **Mitigations Implemented**:
  1. **Blocked Direct ERC-721 Transfers**: `BatchManager._update()` overrides OpenZeppelin ERC-721 and reverts with `DirectTransferNotAllowed` unless invoked internally by `acceptTransfer()`.
  2. **Strict Next-Role Enforcement**: `_expectedNextRole()` enforces `Manufacturer → Distributor → Wholesaler → Pharmacy`, reverting any illegal jump with `InvalidNextRole` or `InvalidStatusTransition`.
  3. **Two-Step Handshake**: Custody never transfers until the designated approved recipient explicitly calls `acceptTransfer(batchId)`.
  4. **Hard Guards on Unsafe States**: `initiateTransfer()`, `acceptTransfer()`, and `dispenseUnits()` all check expiry (`block.timestamp >= expiryDate`), `Recalled`, and `Flagged` statuses before executing.

---

## Threat 4: Front-Running & Race Conditions

- **Attack Vector**: A malicious holder observes a Regulator's `recallBatch()` or `revokeParticipant()` transaction in the mempool and attempts to front-run it with `initiateTransfer()`, `acceptTransfer()`, or `dispenseUnits()`, or a sender cancels a transfer right as the receiver accepts.
- **Impact**: Unsafe batch moves downstream or dispenses just before recall finalization.
- **Mitigations Implemented**:
  1. **Post-Dispense Recall Support**: `recallBatch()` is intentionally permitted from *every* non-Recalled state — including `InTransit`, `PartiallyDispensed`, and `Dispensed` — and clears any active `_pendingTransfers[batchId]`, ensuring front-running a transfer cannot defeat a recall or suppress patient alerts.
  2. **Two-Step Receiver Re-Validation**: `acceptTransfer()` re-checks `roleRegistry.isApproved(msg.sender)`, `status != Recalled`, `status != Flagged`, and `block.timestamp < expiryDate` at execution time.
  3. **Reentrancy Protection**: All state-mutating functions touching ERC-721 mint/transfer or external callbacks (`createBatch`, `acceptTransfer`, `dispenseUnits`, `logTemperature`) are protected with OpenZeppelin `ReentrancyGuard`.
  4. **Emergency Circuit Breaker**: All 4 contracts inherit OpenZeppelin `Pausable` so the Regulator can halt all state mutations instantaneously during an active exploit or mempool incident.

---

## Threat 5: Role-Key Compromise

- **Attack Vector**: Private keys belonging to an approved Manufacturer, Distributor, Wholesaler, Pharmacy, or Admin are stolen or leaked.
- **Impact**: Attacker could mint fraudulent batches, approve bad shipments, or dispense unauthorized units.
- **Mitigations Implemented**:
  1. **Instant On-Chain Revocation**: Admin calls `RoleRegistry.revokeParticipant(wallet, reason)`, immediately stripping both `ParticipantStatus.Approved` and OpenZeppelin `AccessControl` role grants.
  2. **Live Authenticity Devaluation**: `verifyBatch()` verifies `roleRegistry.isApprovedWithRole(batch.manufacturer, Manufacturer)`, so revoking a compromised manufacturer immediately flags authenticity checks.
  3. **Self-Revocation Guard & Multi-Admin Support**: `revokeParticipant()` forbids accidental admin self-revocation (`wallet == msg.sender`), while supporting multiple `REGULATOR_ROLE` / `DEFAULT_ADMIN_ROLE` addresses (recommended: Gnosis Safe multi-sig in production).
  4. **Least-Privilege Separation**: Each role can only invoke functions scoped to its supply-chain stage; `BatchManager.flagBatchFromMonitor()` can only be invoked by the single configured `coldChainMonitor` contract address.

---

## Threat 6: IoT Sensor Spoofing & False Cold-Chain Telemetry

- **Attack Vector**: An external attacker submits bogus temperature readings to trigger denial-of-service auto-flagging on a competitor's shipments, or uses a revoked/unrelated sensor to fake compliant temperatures.
- **Impact**: Supply-chain disruption (false breaches) or undetected potency loss in biologics such as insulin.
- **Mitigations Implemented**:
  1. **Explicit Sensor Registry**: Sensors must be explicitly registered via `ColdChainMonitor.registerSensor(sensor, deviceId, ownerOrg)` by an Admin or the owning approved organization.
  2. **Custody-Scoped Authorization**: `logTemperature()` only accepts readings from the batch's `currentOwner`, `pendingReceiver`, `Admin`, or an *active* sensor whose `ownerOrg` matches the `currentOwner`, `pendingReceiver`, or `Admin` (and whose organization is still approved in `RoleRegistry`). Unrelated orgs and revoked sensors revert with `UnauthorizedTemperatureRecorder`.
  3. **Instant Sensor Revocation**: Compromised devices can be deactivated in one transaction via `revokeSensor(sensor)`.
  4. **Timestamp Drift Validation**: Readings older than 15 minutes or more than 5 minutes in the future are rejected (`InvalidTimestamp`).
  5. **Production Hardening Path**: Hardware secure elements (ATECC608A / TPM) signing readings inside tamper-evident cold-chain loggers with EIP-712 attested telemetry.

---

## Threat 7: Merkle Second-Preimage, Batch-Cross-Replay & Unbounded Read DoS

- **Attack Vector**: An attacker submits an internal 64-byte Merkle node hash as a fabricated leaf (second-preimage attack), reuses a valid unit serial proof from Batch A against Batch B, or forces unbounded on-chain array iteration to cause RPC/gas DoS.
- **Impact**: Forged unit authenticity, cross-batch proof reuse, or unavailable on-chain read calls for long-lived registries.
- **Mitigations Implemented**:
  1. **Double-Hashed Domain-Separated Leaves**: `BatchManager.computeUnitLeaf(batchId, serial)` computes `keccak256(bytes.concat(keccak256(abi.encode(batchId, serial))))`, binding every leaf to its `batchId` and preventing 64-byte internal-node collision with 32-byte leaves (matching OpenZeppelin `MerkleProof` v5).
  2. **Paginated On-Chain Getters**: `RoleRegistry.getParticipants(offset, limit)`, `DrugRegistry.getDrugs(offset, limit)`, `BatchManager.getBatchHistory(batchId, offset, limit)`, and `ColdChainMonitor.getTemperatureLogs(batchId, offset, limit)` enforce explicit pagination (`limit > 0`, reverting with `InvalidPagination`) rather than returning unbounded arrays.
  3. **Slot-Packed History Storage**: `PharmaTypes.HistoryEntry` packs `(address actor, BatchStatus status, uint64 timestamp)` into a single 29-byte storage slot, minimizing gas overhead per custody transition.

---

## Threat & Mitigation Summary Matrix

| # | Threat | Target Contracts | Primary On-Chain Mitigations | Residual Risk / Production Hardening |
|---|---|---|---|---|
| 1 | Counterfeit Medicine Injection | `DrugRegistry`, `BatchManager` | `isApprovedWithRole(Manufacturer)`, unique `approvalNo`, double-hashed `unitsMerkleRoot`, `_dispensedUnits` lock | Physical packaging cloning before first dispense → pair with tamper-evident NFC/HSM seals |
| 2 | Transaction & Telemetry Replay | `BatchManager`, `ColdChainMonitor` | EIP-155 nonces, bitmask `isTransitionAllowed`, deleted `_pendingTransfers`, consumed leaves, `[-900s, +300s]` timestamp bounds | Relayed stale readings within 15-min window → add monotonic sequence counter per sensor |
| 3 | Unauthorized Custody / Workflow Bypass | `BatchManager` | `_update()` blocks direct ERC-721 transfers, `_expectedNextRole()` role order, two-step handshake, expiry/recall/flag guards | Colluding approved parties → regulatory audit logs & anomaly alerts |
| 4 | Front-Running & Race Conditions | All 4 contracts | Recall allowed from any non-Recalled state (incl. `Dispensed`), receiver re-validation in `acceptTransfer`, `ReentrancyGuard`, `Pausable` | Public mempool MEV on mainnet → use private RPC / Flashbots Protect for emergency recalls |
| 5 | Role-Key Compromise | `RoleRegistry`, `BatchManager` | Instant `revokeParticipant()`, live manufacturer check in `verifyBatch()`, self-revocation guard, multi-admin support | Single compromised admin key → deploy `DEFAULT_ADMIN_ROLE` behind Gnosis Safe multisig + Timelock |
| 6 | IoT Sensor Spoofing | `ColdChainMonitor`, `BatchManager` | Explicit sensor registry, custody-scoped authorization (`currentOwner` / `pendingReceiver` / `Admin`), instant `revokeSensor()` | Compromised sensor private key → hardware secure element (ATECC608A / TPM) + EIP-712 attestation |
| 7 | Merkle Second-Preimage & Read DoS | All 4 contracts | Double-hashed `batchId`-bound leaves, paginated getters (`offset`, `limit`), packed `HistoryEntry` storage | Large batch dispense arrays → enforce off-chain chunking (e.g., <=50 serials per tx) |
