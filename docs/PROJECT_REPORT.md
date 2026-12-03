# PharmaChain — Academic & Technical Project Report Outline

## 1. Abstract
Counterfeit medicines, cold-chain excursions, and fragmented recall communications cost thousands of lives and billions of dollars annually across global pharmaceutical supply chains. **PharmaChain** is a full-stack decentralized pharmaceutical traceability platform built on Ethereum (Solidity `^0.8.24` + OpenZeppelin v5), PostgreSQL/Prisma event indexing, IPFS content-addressed certificate storage, and a responsive React 18 web application. Each medicine batch is represented as a non-transferable-by-shortcut ERC-721 token (`tokenId == batchId`) governed by an explicit bitmask state machine, two-step custody handshakes, unit-level Merkle proofs, and real-time cold-chain telemetry auto-flagging. Any consumer or hospital can verify medicine authenticity instantly via QR code without owning a cryptocurrency wallet.

## 2. Problem Statement
- **Counterfeit & Substandard Drugs**: WHO estimates up to 10% of medical products in low- and middle-income countries are falsified or substandard.
- **Lack of End-to-End Traceability**: Siloed ERP databases prevent downstream pharmacies and patients from verifying manufacturer provenance.
- **Cold-Chain Breaches**: Temperature-sensitive biologics (such as Insulin glargine requiring 2–8°C) lose efficacy silently when excursions go unrecorded.
- **Slow, Incomplete Recalls**: Paper and email recall notices take weeks to propagate and lack cryptographic proof of stakeholder acknowledgement.

## 3. Objectives
1. Enforce regulatory participant onboarding, licensing, and instant revocation on-chain (`RoleRegistry`).
2. Prevent duplicate regulatory drug approvals via a canonical formulation registry (`DrugRegistry`).
3. Track batch custody through a strict, role-gated state machine with two-step handshakes (`BatchManager`).
4. Prevent unit-level cloning and double-dispensing using O(1) on-chain Merkle roots (`dispenseUnits` & `verifyUnit`).
5. Automate cold-chain breach detection and quarantine flagging (`ColdChainMonitor`).
6. Provide zero-wallet public QR verification and real-time WebSocket regulatory oversight.

## 4. Literature Gap
Existing pharmaceutical blockchain prototypes frequently suffer from four limitations:
- Storing bulk telemetry or per-unit NFTs on-chain (prohibitive gas costs).
- Allowing arbitrary ERC-721 `transferFrom` calls that bypass supply-chain role ordering.
- Relying on mock/static frontend data instead of real indexed blockchain events.
- Requiring patients to install Web3 wallets to verify medicine authenticity.
PharmaChain directly addresses all four gaps using hybrid ERC-721 batch tokens + Merkle unit roots, locked custody handshakes, a restart-safe PostgreSQL indexer, and read-only JSON-RPC public verification.

## 5. Methodology
1. **Modular Contract Architecture**: Split into 4 focused contracts (<24 KiB each) with a single TypeChain ABI/type layer shared across backend and frontend.
2. **Defense-in-Depth Smart Contract Security**: Custom errors, explicit bitmask transition table, `ReentrancyGuard`, `Pausable`, timestamp drift validation, and >90% line & branch test coverage.
3. **CQRS / Event-Sourced Off-Chain Indexing**: Blockchain writes are canonical; a restart-safe, reorg-aware indexer mirrors events into PostgreSQL and pushes updates via WebSocket.

## 6. System Architecture
*(Reference diagrams in [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) and [`docs/DATA_MODEL.md`](./DATA_MODEL.md).)*

## 7. Implementation Summary
- **Smart Contracts**: `RoleRegistry`, `DrugRegistry`, `BatchManager`, `ColdChainMonitor` (Solidity 0.8.24, Hardhat 2.x, OpenZeppelin v5).
- **Backend**: Node.js + Express + TypeScript, Prisma ORM on PostgreSQL 16 (`docker-compose.yml`), `ws` WebSocket hub, Pinata IPFS + DEV MODE local content-hash store.
- **Frontend**: React 18 + Vite + TypeScript, TailwindCSS design tokens (dark/light), Recharts, React-Leaflet route maps, `qrcode.react`, `html5-qrcode`, `jsPDF` label & audit exports, ethers v6 + MetaMask + WalletConnect.

## 8. Results & Verification
- **Test & Coverage Results**: 23/23 smart-contract tests passing (**100% statement**, **100% function**, **99.44% line**, and **97.39% branch** coverage — every contract >95% across all metrics) plus 10/10 backend Supertest + WebSocket API integration tests passing.
- **Bytecode Efficiency**: Largest contract (`BatchManager`) compiles to 22.83 KiB (under the 24 KiB EVM limit).
- **End-to-End Verification**: Full lifecycle, cold-chain auto-flagging, recall acknowledgement, and counterfeit QR detection all execute as real on-chain transactions in `< 5 seconds` locally.

## 9. Security Analysis
*(Reference full analysis of counterfeit injection, replay, unauthorized transfer, front-running, role-key compromise, and sensor spoofing in [`docs/THREAT_MODEL.md`](./THREAT_MODEL.md).)*

## 10. Future Scope
1. **Hardware IoT Sensor Attestation**: Integrating physical BLE/LoRaWAN cold-chain loggers with embedded secure elements (e.g., ATECC608A) signing EIP-712 temperature attestations directly from refrigerated containers.
2. **Zero-Knowledge Proofs (ZKPs)**: Using zk-SNARKs to allow pharmacies and wholesalers to prove batch provenance and regulatory compliance without revealing proprietary commercial volumes or supplier pricing to competitors.
3. **Layer-2 Rollup Deployment**: Deploying PharmaChain on Ethereum Layer-2 networks (Arbitrum, Optimism, Base, or Polygon zkEVM) to reduce transaction fees by >95% while inheriting Ethereum L1 security.
4. **Government Drug-Database Integration**: Bridging `DrugRegistry` and `RoleRegistry` with national regulatory APIs (e.g., FDA OpenFDA / DSCSA, EMA EudraGMDP, WHO GS1 GTIN registries) via decentralized oracles (Chainlink Functions) for automated license and NDC/ATC verification.
