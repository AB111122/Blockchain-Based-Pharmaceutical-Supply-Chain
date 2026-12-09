# PharmaChain — Known Limitations & Production Hardening Path

This document transparently documents the deliberate engineering trade-offs and local-development boundaries in the current PharmaChain build, along with the concrete production upgrade path for each item.

---

## 1. Simulated IoT Cold-Chain Sensors (No Physical Hardware Attestation)

- **Current Scope**: Temperature and GPS telemetry checkpoints are submitted by a registered Hardhat sensor wallet (`scripts/iot-sensor.ts`, `POST /api/demo/iot-reading`, or manual handler entry in `/logistics/tracking`) calling `ColdChainMonitor.logTemperature()`. On-chain authorization strictly verifies sensor registration, owning-organization approval, custody alignment (`currentOwner`, `pendingReceiver`, or `Admin`), and timestamp drift bounds (`[-900s, +300s]`).
- **Limitation**: In local/demo environments, sensor readings are software-generated rather than signed inside tamper-evident physical hardware. A compromised software key could still emit plausible in-range readings.
- **Production Hardening Path**:
  - Provision physical BLE/LoRaWAN/cellular cold-chain loggers equipped with hardware secure elements (e.g., Microchip `ATECC608A` or TPM 2.0) whose private keys never leave silicon.
  - Require EIP-712 typed structured signatures over `(batchId, tempScaled, latScaled, lngScaled, seqNo, timestamp)` verified on-chain, plus monotonic per-device sequence numbers to eliminate intra-window replay.

---

## 2. Local-Only Default Blockchain Network (Hardhat Chain ID `31337`)

- **Current Scope**: `npm run dev:all` boots an ephemeral local Hardhat JSON-RPC node (`http://127.0.0.1:8545`, Chain ID `31337`), deploys all 4 contracts, and seeds 6 pre-funded demo role signers so evaluators can execute real on-chain transactions immediately without testnet faucets or manual private-key imports.
- **Limitation**: Local Hardhat state resets whenever the node restarts (which the backend indexer detects automatically via `deploymentAddress` / block-hash mismatch and cleanly re-syncs). Local instant-role signers and server-side `/api/demo/*` endpoints are intentionally gated to `chainId === 31337`.
- **Production Hardening Path**:
  - Deploy to **Sepolia** (`npm run deploy:sepolia`) or an Ethereum Layer-2 rollup (**Arbitrum**, **Optimism**, **Base**, or **Polygon zkEVM**) for >95% lower gas fees while inheriting Ethereum L1 finality.
  - Disable `/api/demo/*` and local RPC signers on non-31337 chains (already enforced in `backend/src/services/demoService.ts`) and require hardware/multisig wallets (Gnosis Safe + Timelock) for `DEFAULT_ADMIN_ROLE` and `REGULATOR_ROLE`.

---

## 3. Pinata IPFS Fallback (`DEV MODE` Local Content-Hash Store)

- **Current Scope**: When `PINATA_JWT` is set in `.env`, `/api/ipfs/upload` pins Certificates of Analysis directly to Pinata IPFS (`https://api.pinata.cloud/pinning/pinFileToIPFS`). When `PINATA_JWT` is empty, the backend activates a **DEV MODE Local Content-Hash Store** (`backend/local-ipfs/`), computes deterministic SHA-256 CIDs (`bafydev...`), anchors those real CIDs on-chain, serves them at `GET /api/ipfs/:cid`, and displays a prominent amber `IPFS DEV MODE ACTIVE` banner across the entire UI.
- **Limitation**: Files stored in `backend/local-ipfs/` are persisted only on the local backend disk rather than replicated across public IPFS nodes.
- **Production Hardening Path**:
  - Supply a scoped `PINATA_JWT` (or Filecoin/Web3.Storage pinning cluster) in production secrets management, verify content integrity via SHA-256/CIDv1 client-side checks, and optionally encrypt sensitive CoA documents for role-restricted access while keeping public safety metadata readable.

---

## 4. Off-Chain Convenience Manifest for Unit Serials

- **Current Scope**: Only the O(1) `bytes32 unitsMerkleRoot` and consumed leaf flags (`_dispensedUnits[batchId][leaf]`) are stored on-chain in `BatchManager.sol`. The human-readable list of generated unit serial strings (`unitSerialsJson`) is cached in PostgreSQL **only after** `POST /api/batches/:batchId/serials` verifies that the recomputed Merkle root matches the canonical on-chain `unitsMerkleRoot`.
- **Limitation**: If PostgreSQL is wiped without re-uploading a batch's serial list, on-chain proof verification still works for any caller who supplies a `(serial, proof)` pair (e.g., encoded in a QR code), but the pharmacy UI cannot auto-list sealed serials until the manufacturer re-uploads the manifest.
- **Production Hardening Path**: Pin the serialized unit manifest (encrypted or hashed) to IPFS alongside the CoA CID so any authorized Pharmacy can deterministically reconstruct the Merkle tree without relying on a centralized database.

---

## 5. Embedded PostgreSQL Local Fallback

- **Current Scope**: `docker-compose.yml` provides a standard PostgreSQL 16 container (`postgres:16-alpine`). When Docker is unavailable on a developer workstation, `scripts/dev-all.ts` automatically falls back to a local `embedded-postgres` server on `127.0.0.1:5432` with identical schema and credentials.
- **Limitation**: Embedded PostgreSQL is strictly for local development and automated testing, not production persistence or high availability.
- **Production Hardening Path**: Run managed PostgreSQL 16 (RDS / Cloud SQL / Neon) with automated backups, TLS connections, and read replicas.
