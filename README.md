# PharmaChain — Blockchain-Based Pharmaceutical Supply Chain

Tamper-proof end-to-end pharmaceutical batch tracking, cold-chain telemetry monitoring, instant zero-wallet QR authenticity verification, unit-level Merkle dispensing, and regulatory recall enforcement on Ethereum.

## Quick Start (One Command)

```bash
# 1. Copy environment variables
cp .env.example .env && cp .env.example backend/.env

# 2. Install dependencies
npm install
npm --prefix backend install
npm --prefix frontend install

# 3. Compile contracts & generate shared TypeChain types
npm run compile

# 4. Launch Postgres + Hardhat Node + Deploy & Seed + Backend Indexer + Frontend
npm run dev:all
```

Once running:
- **Frontend Web App**: `http://localhost:5173`
- **Live Demo Studio**: `http://localhost:5173/demo`
- **Public Medicine Verification (No Wallet)**: `http://localhost:5173/verify`
- **Backend REST API**: `http://localhost:4000/api/health`
- **Hardhat Local RPC**: `http://127.0.0.1:8545` (Chain ID `31337`)

## Documentation Suite

All detailed technical, security, and academic documentation lives in [`docs/`](./docs/):

- [Full Setup & Operations Guide](./docs/README.md)
- [System Architecture & Mermaid Diagrams](./docs/ARCHITECTURE.md)
- [On-Chain vs Off-Chain Data Model](./docs/DATA_MODEL.md)
- [Role-Permission Matrix](./docs/ROLE_MATRIX.md)
- [Smart Contract Reference](./docs/CONTRACT_REFERENCE.md)
- [Backend REST & WebSocket API Reference](./docs/API_REFERENCE.md)
- [Security Threat Model](./docs/THREAT_MODEL.md)
- [Smart Contract Test Cases & Coverage](./docs/TEST_CASES.md)
- [Project Report Outline](./docs/PROJECT_REPORT.md)
- [5-Minute Viva & Demo Script](./docs/VIVA_SCRIPT.md)