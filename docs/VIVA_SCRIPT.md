# PharmaChain — 5-Minute Live Viva & Demo Script

**Pre-Demo Setup (30 seconds before presenting)**:
Run `npm run dev:all` from the repository root and open `http://localhost:5173`. Keep `/demo` and `/verify` ready in browser tabs.

---

### Minute 0:00 – 0:45 | Problem & Architecture Overview (`/`)
1. Show the **Landing Page** with live stats pulled from the blockchain indexer (Total Batches, Verified Scans, Active Participants, Recalls).
2. Explain the core innovation in 3 sentences:
   - *"Every medicine batch is an ERC-721 token on Ethereum (`tokenId == batchId`), governed by a strict bitmask state machine and two-step custody handshakes."*
   - *"Instead of minting millions of expensive unit NFTs, each batch commits a client-side Merkle root of all unit serials on-chain—preventing cloning and double-dispensing in O(1) storage."*
   - *"The blockchain is the single source of truth; PostgreSQL + WebSocket mirror events for instant search, analytics, and regulatory alerts."*

### Minute 0:45 – 1:45 | Zero-Wallet Consumer QR Verification (`/verify`)
1. Open **Verify Medicine** (highlight that NO wallet is connected).
2. Click **Batch #1 (Insulin glargine 100IU/mL)** with unit serial `PHC-B0001-U00001`:
   - Point out the green **AUTHENTIC MEDICINE** verdict, expiry countdown, manufacturer license, Merkle unit status (`Valid Merkle Leaf — Already Dispensed`), **cold-chain temperature chart** (2–8°C band), **Leaflet route map** (Boston → Newark → Chicago → San Francisco), and **animated custody timeline** with tx proof chips.
3. Click **Counterfeit #999999**:
   - Show the red **SUSPICIOUS / UNVERIFIED** card immediately returned from `verifyBatch(999999)` and note that this automatically logged a suspicious-scan alert for the Regulator.

### Minute 1:45 – 2:45 | Live End-to-End Real Transaction Demo (`/demo`)
1. Navigate to **Live Demo Studio** (`/demo`).
2. Click **"Run Full Journey (6+ Real Txs)"**:
   - Watch real Hardhat transactions execute live via WebSocket: Manufacturer mints ERC-721 batch with Merkle root → QA approves → Distributor logs 4.3°C IoT checkpoint & accepts custody → Wholesaler accepts → Pharmacy verifies & accepts → Pharmacy dispenses 3 units with Merkle proofs.
3. Click **"Inspect Batch Details"** on the newly minted batch to show its generated QR labels & PDF download.

### Minute 2:45 – 3:45 | Cold-Chain Breach Auto-Flagging & Regulatory Recall (`/demo` → `/admin`)
1. On `/demo`, click **"Trigger Real 15.4°C Breach"**:
   - Explain how `ColdChainMonitor.logTemperature()` detects `15.4°C > 8.0°C`, emits `TemperatureBreach`, and calls `BatchManager.flagBatchFromMonitor()` to automatically lock transfers and dispensing on-chain.
2. Switch to **Regulator / Admin** via `/connect` → **Admin Overview** (`/admin`):
   - Show live KPI charts, the real-time WebSocket activity feed, **Participants** (approve the pending *Apex Regional Pharmacy* request live!), and **Alerts Center** (showing the 15.4°C breach + the counterfeit `#999999` scan alert).
3. On **Batch Monitor**, click **Recall** on the breached batch (or run the Recall demo), then switch to **Pharmacy → Recall Notices** (`/pharmacy/recalls`) to click **"Acknowledge Recall On-Chain"**.

### Minute 3:45 – 4:30 | Pharmacy Merkle Unit Dispensing & Audit Export (`/pharmacy/inventory` → `/admin/audit`)
1. In **Pharmacy Inventory**, open **"Dispense Units"** on Batch #1:
   - Point out already-dispensed serials are greyed out (verified via on-chain `verifyUnit`), select a sealed unit serial, sign the real `dispenseUnits` transaction, and show the confirmation modal + confetti!
2. Briefly show **Audit & Reports** (`/admin/audit`) and click **Export PDF** to demonstrate regulator-ready compliance reporting.

### Minute 4:30 – 5:00 | Engineering Rigor & Q&A Wrap-Up
- Mention: **4 modular contracts under 24 KiB**, **23/23 smart-contract tests + 10/10 Supertest API tests passing**, **99.44% line & 97.39% branch coverage**, **restart-safe/reorg-aware indexer**, **IPFS Pinata + visible DEV MODE fallback**, and **future roadmap** (hardware TPM IoT sensors, ZKPs, Ethereum L2 rollups, OpenFDA integration).
