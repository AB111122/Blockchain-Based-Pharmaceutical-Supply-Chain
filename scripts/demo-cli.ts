import fs from "fs";
import path from "path";
import { ethers } from "hardhat";
import { buildUnitMerkleTree, generateUnitSerials } from "../shared/merkle";
import { BatchManager, ColdChainMonitor } from "../shared/typechain-types";

/**
 * Full CLI Demo executing real on-chain transactions:
 *  1. Full Journey (Manufacture -> QualityApprove -> Distribute -> Wholesale -> Pharmacy -> Dispense)
 *  2. Cold-Chain Breach (Refrigerated batch breaches 8C -> auto-flagged on-chain)
 *  3. Recall & Acknowledgement (Admin recalls breached batch -> holder acknowledges)
 *  4. Counterfeit Verification Check (Non-existent batch ID returns exists=false, authentic=false)
 */
async function main() {
  const root = path.resolve(__dirname, "..");
  const deploymentsPath = path.join(root, "shared", "deployments.json");
  if (!fs.existsSync(deploymentsPath)) {
    throw new Error("shared/deployments.json not found. Run npm run deploy:local first.");
  }
  const deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf8"));
  const [admin, manufacturer, distributor, wholesaler, pharmacy, , sensor] = await ethers.getSigners();

  const batchManager = (await ethers.getContractAt(
    "BatchManager",
    deployments.contracts.BatchManager.address,
  )) as unknown as BatchManager;
  const coldChainMonitor = (await ethers.getContractAt(
    "ColdChainMonitor",
    deployments.contracts.ColdChainMonitor.address,
  )) as unknown as ColdChainMonitor;

  console.log("\n========================================================");
  console.log("  PharmaChain CLI End-to-End Real Blockchain Demo");
  console.log("========================================================\n");

  const now = (await ethers.provider.getBlock("latest"))!.timestamp;

  // --- SCENARIO 1: FULL JOURNEY ---
  const nextId = Number(await batchManager.getBatchCount()) + 1;
  const serials = generateUnitSerials(nextId, 10);
  const tree = buildUnitMerkleTree(nextId, serials);

  console.log(`1️⃣  [Full Journey] Minting Batch #${nextId} (Insulin glargine 100IU/mL, 2–8°C)...`);
  let tx = await batchManager.connect(manufacturer).createBatch({
    drugId: 3n,
    mfgDate: BigInt(now - 60),
    expiryDate: BigInt(now + 86400 * 180),
    quantity: 10,
    minTemp: 20,
    maxTemp: 80,
    certificateCID: `bafydevcertcli${nextId}verified`,
    unitsMerkleRoot: tree.root,
  });
  await tx.wait();
  console.log(`   ✔ Minted (tx: ${tx.hash})`);

  tx = await batchManager.connect(manufacturer).approveQuality(BigInt(nextId), "");
  await tx.wait();
  console.log(`   ✔ Quality Approved (tx: ${tx.hash})`);

  tx = await batchManager.connect(manufacturer).initiateTransfer(BigInt(nextId), distributor.address);
  await tx.wait();
  tx = await coldChainMonitor
    .connect(sensor)
    .logTemperature(BigInt(nextId), 44, 42360100, -71058900, "Boston Dispatch Dock", now);
  await tx.wait();
  tx = await batchManager.connect(distributor).acceptTransfer(BigInt(nextId));
  await tx.wait();
  console.log(`   ✔ Received by Distributor (4.4°C compliant)`);

  tx = await batchManager.connect(distributor).initiateTransfer(BigInt(nextId), wholesaler.address);
  await tx.wait();
  tx = await batchManager.connect(wholesaler).acceptTransfer(BigInt(nextId));
  await tx.wait();
  console.log(`   ✔ Received by Wholesaler`);

  tx = await batchManager.connect(wholesaler).initiateTransfer(BigInt(nextId), pharmacy.address);
  await tx.wait();
  tx = await batchManager.connect(pharmacy).acceptTransfer(BigInt(nextId));
  await tx.wait();
  console.log(`   ✔ Received by Pharmacy`);

  const dispenseUnitsList = serials.slice(0, 3);
  tx = await batchManager
    .connect(pharmacy)
    .dispenseUnits(
      BigInt(nextId),
      dispenseUnitsList,
      dispenseUnitsList.map((s) => tree.getProof(s)),
    );
  await tx.wait();
  console.log(`   ✔ Dispensed 3 verified units via Merkle proofs (tx: ${tx.hash})\n`);

  // --- SCENARIO 2 & 3: COLD-CHAIN BREACH + RECALL ---
  const breachId = Number(await batchManager.getBatchCount()) + 1;
  const breachSerials = generateUnitSerials(breachId, 5);
  const breachTree = buildUnitMerkleTree(breachId, breachSerials);

  console.log(`2️⃣  [Cold-Chain Breach & Recall] Minting Batch #${breachId} (2–8°C)...`);
  await (
    await batchManager.connect(manufacturer).createBatch({
      drugId: 3n,
      mfgDate: BigInt(now - 60),
      expiryDate: BigInt(now + 86400 * 180),
      quantity: 5,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: `bafydevcertbreach${breachId}`,
      unitsMerkleRoot: breachTree.root,
    })
  ).wait();
  await (await batchManager.connect(manufacturer).approveQuality(BigInt(breachId), "")).wait();
  await (
    await batchManager.connect(manufacturer).initiateTransfer(BigInt(breachId), distributor.address)
  ).wait();

  const breachTs = (await ethers.provider.getBlock("latest"))!.timestamp;
  tx = await coldChainMonitor
    .connect(sensor)
    .logTemperature(BigInt(breachId), 148, 40735700, -74172400, "Newark Reefer Fault", breachTs);
  await tx.wait();
  console.log(`   ⚠ Logged 14.8°C (> 8.0°C) -> Auto-Flagged on-chain! (tx: ${tx.hash})`);

  tx = await batchManager
    .connect(admin)
    .recallBatch(BigInt(breachId), "Cold-chain excursion above 8°C — potency compromised");
  await tx.wait();
  console.log(`   🚨 Recalled by Regulator (tx: ${tx.hash})`);

  tx = await batchManager.connect(manufacturer).acknowledgeRecall(BigInt(breachId));
  await tx.wait();
  console.log(`   ✔ Recall Acknowledged by current holder (tx: ${tx.hash})\n`);

  // --- SCENARIO 4: COUNTERFEIT SCAN ---
  console.log(`3️⃣  [Counterfeit Check] Calling verifyBatch(999999)...`);
  const counterfeit = await batchManager.verifyBatch(999999n);
  console.log(
    `   ✖ Result -> exists: ${counterfeit.exists}, authentic: ${counterfeit.authentic} (SUSPICIOUS / COUNTERFEIT)\n`,
  );

  console.log("✅ All CLI demo scenarios executed on-chain successfully!\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
