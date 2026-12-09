# PROJECT: PharmaChain – Blockchain-Based Pharmaceutical Supply Chain

## ROLE
Act as a senior blockchain architect and full-stack engineer with strong UI/UX skills. Build a complete, working, demo-ready project. Everything must run on a real blockchain (local Hardhat node first, Sepolia optional). Every action shown in the UI must be a real on-chain transaction. No mock data in the core flow.

## PROBLEM
Counterfeit and expired medicines, no end-to-end traceability, cold-chain breaches, and slow recalls. The system provides tamper-proof tracking of every medicine batch from manufacturer to patient, with instant verification by anyone via QR code.

## ACTORS
1. Admin / Regulator: approves/revokes participants, recalls batches, sees all analytics.
2. Manufacturer: registers drugs, creates batches, uploads quality certificates.
3. Distributor: receives batches, transports them, logs temperature and location.
4. Wholesaler: receives from distributor, stores, sells to pharmacies.
5. Pharmacy / Hospital: receives stock, dispenses units to patients.
6. Consumer / Patient (no wallet): scans QR, verifies authenticity and full history.

## FIXED TECH DECISIONS (do not deviate)
- Contracts: Solidity ^0.8.24, OpenZeppelin v5 (AccessControl, Pausable, ReentrancyGuard, ERC721, MerkleProof), Hardhat 2.x + hardhat-toolbox, Chai tests, solidity-coverage, hardhat-gas-reporter. Custom errors only. Optimizer on. Keep each contract under the 24KB limit by splitting into modules.
- Batch token: ERC-721, one token per batch (tokenId == batchId). Quantity is tracked as a field, not as tokens.
- Frontend: React 18 + Vite + TypeScript, TailwindCSS, shadcn/ui, Framer Motion, Recharts, Lucide, ethers v6, react-router, TanStack Query, Zustand, react-leaflet, qrcode.react, html5-qrcode, jsPDF + jspdf-autotable, canvas-confetti. Font: Inter.
- Backend: Node.js + Express + TypeScript, PostgreSQL via Prisma (provide docker-compose.yml), WebSocket (ws) for live push. Includes an event indexer that listens to contract events and mirrors them into Postgres for search, analytics and notifications. The chain remains the source of truth.
- IPFS: Pinata (JWT from .env). Only the CID is stored on-chain. If no Pinata key is set, fall back to a clearly labeled "DEV MODE" local content-hash store, and show a visible banner in the UI when this is active.
- Wallet: MetaMask (EIP-1193) plus WalletConnect. Public verify page works with a read-only JSON-RPC provider, no wallet.

## SMART CONTRACT REQUIREMENTS
1. RoleRegistry: admin registers/approves/revokes participants (name, licenseNo, role, wallet, location, status). Self-service requestRegistration(). Events on every change.
2. DrugRegistry: manufacturer registers a drug (name, genericName, dosageForm, strength, storageConditions, approvalNo, atcCode). Prevent duplicate approvalNo.
3. BatchManager (ERC-721): batchId, drugId, manufacturer, mfgDate, expiryDate, quantity, remainingQuantity, certificateCID, minTemp, maxTemp (int16, scaled x10), currentOwner, status, unitsMerkleRoot.
4. Strict status state machine: Manufactured → QualityApproved → InTransit → ReceivedByDistributor → InTransit → ReceivedByWholesaler → InTransit → ReceivedByPharmacy → PartiallyDispensed → Dispensed. Side states: Recalled, Expired, Flagged, Rejected. Define an explicit transition table, and revert with custom errors on any illegal transition. Role-gate who may trigger each transition. Specify exactly how Flagged and Rejected interact with the main flow (e.g., which can resume, which are terminal).
5. Custody: initiateTransfer(batchId, to) by the current owner; acceptTransfer / rejectTransfer by the receiver (two-step handshake). Receiver must be an approved participant with the correct next role. Transfers can be cancelled by the sender before acceptance. Events with timestamps.
6. Cold chain: logTemperature(batchId, temp, locationHash/lat-lng, timestamp) by authorized current handlers or registered sensor addresses. Auto-flag if outside range and emit TemperatureBreach. Reject timestamps too far from block.timestamp.
7. Unit tracking: a Merkle root of unit serials per batch. dispenseUnits(batchId, serials[], proofs[]) verifies the proofs, marks each leaf as dispensed in a mapping so a serial can never be dispensed twice, and decrements remainingQuantity. verifyUnit(batchId, serial, proof) is a view function returning valid/dispensed.
8. Recall: recallBatch(batchId, reason) by admin or the batch manufacturer. Emits an event, blocks any further transfer or dispense, and holders can call acknowledgeRecall().
9. Expiry: markExpired(batchId) callable by anyone once past expiry; dispense and transfer must revert on expired batches.
10. verifyBatch(batchId) is a free view returning: exists, authentic (minted by an approved manufacturer), owner, status, isExpired, isRecalled, expiry timestamp, and a paginated history getter. Also keep a lightweight on-chain history array of (actor, status, timestamp) per batch.
11. Security: role checks on every state-changing function, ReentrancyGuard, Pausable emergency stop, input validation, gas optimization (packed structs, calldata, custom errors). Write docs/THREAT_MODEL.md covering counterfeit injection, replay, unauthorized transfer, front-running, role-key compromise, and sensor spoofing, each with its mitigation.
12. Tests: >90% line and branch coverage, covering every revert path and the full journey. Deploy scripts must deploy all contracts, wire roles, seed demo data (drugs such as Paracetamol 500mg, Amoxicillin 250mg, Insulin glargine 100IU/mL with 2–8°C storage), fund 6 demo accounts (one per role), and write addresses + ABIs to a shared JSON consumed by the frontend and backend.

## APPLICATION PAGES (all connected to the deployed contracts)
Public
1. Landing: hero with animated supply-chain visual, live stats read from chain/indexer (total batches, verified scans, active participants, recalls), 4-step "How it works", role cards, CTAs "Connect Wallet" and "Verify Medicine".
2. Verify Medicine (no login): scan QR or enter batch ID (and optional unit serial). Big green AUTHENTIC or red SUSPICIOUS / RECALLED / EXPIRED card, drug details, manufacturer, expiry countdown, vertical animated timeline (actor, location, time, tx hash with explorer link), temperature chart, route map. Log each verification as a scan event in the backend (for the "suspicious scan attempts" alert).
3. Connect Wallet: MetaMask connect, detect role from the contract, redirect to the correct dashboard; unregistered wallets see the "Request Registration" form (on-chain requestRegistration).
Admin
4. Overview: KPI cards, charts (batches/month, participants by role, flagged vs healthy, recalls), recent transactions, live activity feed.
5. Participants: pending requests, approve/reject/revoke, search/filter, license details, activity history.
6. Batch monitor: all batches, status filters, details drawer, one-click recall with reason.
7. Alerts center: temperature breaches, expired stock, suspicious scans, recall acknowledgements.
8. Audit log and reports: filterable on-chain event log, export PDF/CSV.
Manufacturer
9. Register Drug form + catalog.
10. Create Batch wizard (details → certificate upload to IPFS → confirm tx). On success: printable QR labels (single and bulk) and PDF; generate unit serials and the Merkle tree client-side.
11. My Batches: status chips, quantity left, expiry warnings, "Transfer to Distributor".
12. Analytics: production trends, regional distribution, recall history.
Distributor / Wholesaler
13. Incoming Shipments: accept/reject with condition checks.
14. Inventory: stock, expiry sort, temperature compliance.
15. Shipment Tracking: live map, temperature chart, "Log Checkpoint" form, and a simulated IoT sensor button/script that sends real on-chain readings.
16. Outgoing Transfers: choose next participant, create transfer, track acceptance.
Pharmacy / Hospital
17. Receive Stock: scan QR and verify against the chain before accepting.
18. Inventory and Dispense: dispense units (reduces on-chain quantity), low-stock and near-expiry alerts.
19. Recall notices: highlighted banner with affected batches and instructions, plus an acknowledge button.
Common
20. Batch Details (reusable across roles): info, timeline, documents, QR, tx hashes, role-appropriate actions.
21. Notifications panel, profile/settings, dark/light toggle, network/wallet status indicator, and a transaction modal (pending → confirmed → failed) with a toast on every chain action.

## UI/UX STANDARDS
- Premium fintech/health-tech look: glassmorphism cards, soft gradients, rounded-2xl, subtle shadows. Palette: deep teal/blue primary, emerald success, amber warning, red danger. Implement as design tokens (CSS variables) supporting dark and light themes.
- Fully responsive (desktop/tablet/mobile), collapsible sidebar, sticky top bar, breadcrumbs.
- Animations: page transitions, skeleton loaders, animated counters, timeline that draws on load, confetti/checkmark on successful tx.
- Color-coded status badge component for every state, with consistent icons.
- Designed empty, error and loading states on every page.
- Data tables with search, sort, filter, pagination. Charts with tooltips.
- Accessibility: WCAG AA contrast, keyboard navigation, aria labels, focus rings.
- A reusable "Blockchain Proof" chip (truncated hash, copy button, explorer link) on every important record.
- Network guard: warn and offer to switch if MetaMask is on the wrong chain.

## REAL-TIME
Frontend subscribes to contract events (ethers v6 provider.on with a polling fallback). Backend indexer pushes via WebSocket to drive the activity feed and notifications without refresh. The indexer must be restart-safe (stores last processed block, handles reorgs on testnet).

## DEMO MODE
A /demo page and a CLI script with: pre-funded role accounts, seeded data, one-click "Simulate full journey" (manufacture → distribute → wholesale → pharmacy → dispense), plus counterfeit-scan, cold-chain-breach and recall demos. Each step executes real transactions and shows live progress.

## ENGINEERING RULES
- Never leave TODOs, stubs or placeholder code. Do not skip files.
- No fake data in the core flow: reads come from the chain or the indexer, writes are real transactions.
- Use one typed contracts layer (TypeChain) shared by frontend and backend. Single source of truth for ABIs/addresses.
- Every secret goes in .env with a committed .env.example. Never hardcode keys.
- After each phase: run the relevant build, tests and linters yourself, fix failures, and only then report completion.
- Commit-quality code: consistent formatting (ESLint + Prettier), meaningful names, brief comments on non-obvious logic.

## DELIVERABLES
Folder structure: contracts/, test/, scripts/, frontend/, backend/, docs/.
docs/ must contain: README (prerequisites, install, run node, deploy, run backend, run frontend, connect MetaMask to localhost 8545 / chain 31337, run tests); architecture diagrams (system, data flow, batch-journey sequence) in Mermaid; on-chain vs off-chain ER/data model; role-permission matrix; backend API list; contract function reference; test case list; THREAT_MODEL.md; project report outline (abstract, problem, objectives, literature gap, methodology, architecture, implementation, results, security analysis, future scope: IoT sensors, zero-knowledge proofs, layer-2, government drug-database integration); and a 5-minute viva/demo script.

## DEFINITION OF DONE
- `npx hardhat test` passes and `npx hardhat coverage` reports >90%.
- One command starts everything (node, deploy+seed, backend, frontend) via a root `npm run dev:all` script.
- The full demo journey works end-to-end in the browser with real transactions, including the counterfeit, cold-chain and recall demos.
- No console errors on any page, and every page has loading, empty and error states.