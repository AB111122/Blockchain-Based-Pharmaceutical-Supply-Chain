# PharmaChain — Role-Permission Matrix

## 1. Smart Contract Function Permissions

| Contract & Function | Admin / Regulator | Manufacturer | Distributor | Wholesaler | Pharmacy / Hospital | Consumer (No Wallet) | Registered IoT Sensor |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `RoleRegistry.registerParticipant` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `RoleRegistry.requestRegistration` | ❌ | ❌ (unreg only) | ❌ (unreg only) | ❌ (unreg only) | ❌ (unreg only) | ✅ (self-apply) | ❌ |
| `RoleRegistry.approveParticipant` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `RoleRegistry.rejectParticipant` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `RoleRegistry.revokeParticipant` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `DrugRegistry.registerDrug` | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `DrugRegistry.setDrugActive` | ✅ | ✅ (own drug) | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.createBatch` | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.approveQuality` | ✅ | ✅ (own batch) | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.initiateTransfer` | ❌ | ✅ (→ Dist) | ✅ (→ Whl) | ✅ (→ Phm) | ❌ | ❌ | ❌ |
| `BatchManager.cancelTransfer` | ❌ | ✅ (sender) | ✅ (sender) | ✅ (sender) | ❌ | ❌ | ❌ |
| `BatchManager.acceptTransfer` | ❌ | ❌ | ✅ (receiver) | ✅ (receiver) | ✅ (receiver) | ❌ | ❌ |
| `BatchManager.rejectTransfer` | ❌ | ❌ | ✅ (receiver) | ✅ (receiver) | ✅ (receiver) | ❌ | ❌ |
| `BatchManager.resolveRejected` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.flagBatch` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.resolveFlag` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.dispenseUnits` | ❌ | ❌ | ❌ | ❌ | ✅ (holder) | ❌ | ❌ |
| `BatchManager.recallBatch` | ✅ | ✅ (own batch) | ❌ | ❌ | ❌ | ❌ | ❌ |
| `BatchManager.acknowledgeRecall` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `BatchManager.markExpired` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (any) | ✅ |
| `BatchManager.verifyBatch` / `verifyUnit` | ✅ (free view) | ✅ | ✅ | ✅ | ✅ | ✅ (no wallet) | ✅ |
| `ColdChainMonitor.registerSensor` | ✅ | ✅ (own org) | ✅ (own org) | ✅ (own org) | ✅ (own org) | ❌ | ❌ |
| `ColdChainMonitor.revokeSensor` | ✅ | ✅ (own org) | ✅ (own org) | ✅ (own org) | ✅ (own org) | ❌ | ❌ |
| `ColdChainMonitor.logTemperature` | ✅ | ✅ (holder/recv) | ✅ (holder/recv) | ✅ (holder/recv) | ✅ (holder/recv) | ❌ | ✅ (org-scoped) |
| `*.pause()` / `*.unpause()` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

## 2. Application Portal Route Access

| Portal Route | Primary Role(s) | Key Capabilities |
|---|---|---|
| `/`, `/verify`, `/connect`, `/demo` | All / Public | Landing stats, zero-wallet QR verify, wallet connect & self-register, real-tx demo studio |
| `/admin`, `/admin/participants`, `/admin/batches`, `/admin/alerts`, `/admin/audit` | Admin / Regulator | KPI charts, approve/reject/revoke, recall, resolve flags, alerts, PDF/CSV audit exports |
| `/manufacturer`, `/manufacturer/drugs`, `/manufacturer/create-batch`, `/manufacturer/analytics` | Manufacturer | Register drugs, 3-step batch wizard + IPFS + Merkle + QR PDF, QA approve, transfer |
| `/logistics`, `/logistics/inventory`, `/logistics/tracking`, `/logistics/transfers` | Distributor, Wholesaler | Accept/reject incoming, FEFO inventory, route map + IoT checkpoint logging, dispatch |
| `/pharmacy`, `/pharmacy/inventory`, `/pharmacy/recalls` | Pharmacy / Hospital | QR verify before accept, Merkle-proof unit dispense, low-stock/expiry alerts, recall ack |
| `/batches/:batchId`, `/notifications`, `/settings` | All Roles | Full batch record, live WebSocket notifications, dark/light theme & network status |
