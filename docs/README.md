# PharmaChain — Setup, Deployment & Operations Guide

## 1. Prerequisites

| Tool | Minimum Version | Purpose |
|---|---|---|
| Node.js | v20.x or v22.x | Hardhat, Backend Express API, Vite React Frontend |
| npm | v10+ | Dependency installation & workspace scripts |
| Docker & Docker Compose | v24+ / Compose v2+ | PostgreSQL 16 database container |
| MetaMask (optional) | Latest browser extension | Web3 transaction signing (local Hardhat signers are also built-in for instant demoing) |

## 2. Installation

```bash
# Clone repository and install all packages
npm install
npm --prefix backend install
npm --prefix frontend install

# Configure environment files (never commit .env!)
cp .env.example .env
cp .env.example backend/.env
```

> **IPFS Configuration**: To pin Certificates of Analysis to Pinata IPFS in production, set `PINATA_JWT` in `.env`. When `PINATA_JWT` is empty, PharmaChain automatically activates **DEV MODE Local Content-Hash Store** and displays a visible amber banner across the UI while still anchoring real content-hash CIDs on-chain.

## 3. One-Command Startup (`npm run dev:all`)

```bash
npm run compile
npm run dev:all
```

This single script starts:
1. PostgreSQL 16 via `docker compose up -d postgres` and runs `prisma db push`
2. Local Hardhat Ethereum node on `http://127.0.0.1:8545` (Chain ID `31337`)
3. Smart contract deployment + seeding (`scripts/deploy-and-seed.ts`), writing addresses & ABIs to `shared/deployments.json`
4. Backend Express API, restart-safe event indexer, and WebSocket server on `http://localhost:4000`
5. Vite React 18 frontend on `http://localhost:5173`

## 4. Manual Step-by-Step Execution

### Start PostgreSQL
```bash
docker compose up -d postgres
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:push
```

### Start Local Hardhat Node (Terminal 1)
```bash
npm run node
```

### Deploy & Seed Contracts (Terminal 2)
```bash
npm run compile
npm run deploy:local
```
This deploys `RoleRegistry`, `DrugRegistry`, `BatchManager`, and `ColdChainMonitor`, wires roles, seeds 4 drugs (`Paracetamol 500mg`, `Amoxicillin 250mg`, `Insulin glargine 100IU/mL`, `Azithromycin 500mg`), mints 4 batches across supply-chain states, registers an IoT sensor, submits 1 pending pharmacy application, and outputs `shared/deployments.json`.

### Start Backend API + Indexer (Terminal 3)
```bash
npm run dev:backend
```

### Start Frontend Web App (Terminal 4)
```bash
npm run dev:frontend
```

## 5. Connecting MetaMask to Hardhat Localhost

1. Open MetaMask → **Network Selector** → **Add Network** → **Add a network manually**.
2. Enter:
   - **Network Name**: `Hardhat Localhost 31337`
   - **New RPC URL**: `http://127.0.0.1:8545`
   - **Chain ID**: `31337`
   - **Currency Symbol**: `ETH`
3. Import any of the Hardhat node accounts printed when running `npm run node` (Account #0 = Admin/Regulator, #1 = Manufacturer, #2 = Distributor, #3 = Wholesaler, #4 = Pharmacy, #5 = Consumer).
4. **Tip**: On `/connect`, PharmaChain also provides one-click **Local Hardhat Role Signers** so you can switch roles and sign real on-chain transactions immediately without manually importing keys.

## 6. Deploying to Sepolia Testnet (Optional)

1. Set `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` in `.env`.
2. Update `CHAIN_ID=11155111`, `VITE_CHAIN_ID=11155111`, `RPC_URL`, and `VITE_EXPLORER_URL=https://sepolia.etherscan.io`.
3. Run:
```bash
npm run deploy:sepolia
```

## 7. Running Smart Contract Tests, Coverage, Gas Report & CLI Demo

```bash
# Run full Chai test suite
npx hardhat test

# Run solidity-coverage (>90% line and branch coverage)
npx hardhat coverage

# Run with gas reporter enabled
REPORT_GAS=true npx hardhat test

# Execute end-to-end real transaction CLI demo against localhost
npm run demo:cli

# Send a real on-chain simulated IoT sensor checkpoint
BATCH_ID=2 TEMP_C=21.2 LOCATION="I-95 Reefer Checkpoint" npm run sensor:sim
```
