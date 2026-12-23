import { ethers } from "ethers";
import {
  BatchManager__factory,
  ColdChainMonitor__factory,
} from "../../../shared/typechain-types";
import { buildUnitMerkleTree, generateUnitSerials } from "../../../shared/merkle";
import { getProvider } from "../blockchain/provider";
import { loadDeployments } from "../config";
import { prisma } from "../db";
import { wsHub } from "./websocket";
import { chainIndexer } from "../blockchain/indexer";

export interface DemoStepResult {
  step: number;
  title: string;
  actor: string;
  txHash?: string;
  status: "completed" | "warning" | "danger";
  detail: string;
}

async function getDemoSigners() {
  const deployments = loadDeployments();
  if (!deployments) throw new Error("Contracts not deployed yet.");
  const provider = getProvider();
  const acc = deployments.demoAccounts;
  if (!acc.admin || !acc.manufacturer || !acc.distributor || !acc.wholesaler || !acc.pharmacy) {
    throw new Error("Demo accounts missing from deployment manifest.");
  }

  if (deployments.chainId === 31337) {
    // Uses Hardhat node unlocked local RPC signers — zero hardcoded private keys
    return {
      deployments,
      provider,
      admin: await provider.getSigner(acc.admin.address),
      manufacturer: await provider.getSigner(acc.manufacturer.address),
      distributor: await provider.getSigner(acc.distributor.address),
      wholesaler: await provider.getSigner(acc.wholesaler.address),
      pharmacy: await provider.getSigner(acc.pharmacy.address),
      sensor: await provider.getSigner((acc.sensor || acc.distributor).address),
    };
  }

  // On live testnets (e.g., Sepolia), sign real on-chain demo transactions using server-side env secrets
  const adminKey = (process.env.DEPLOYER_PRIVATE_KEY || "").trim();
  const demoMnemonic = (process.env.DEMO_MNEMONIC || "").trim();
  if (!adminKey || !demoMnemonic) {
    throw new Error(
      "Server-side demo runner requires DEPLOYER_PRIVATE_KEY and DEMO_MNEMONIC environment variables on live testnets.",
    );
  }
  const derive = (idx: number) =>
    ethers.HDNodeWallet.fromPhrase(demoMnemonic, undefined, `m/44'/60'/0'/0/${idx}`).connect(
      provider,
    );

  return {
    deployments,
    provider,
    admin: new ethers.Wallet(adminKey, provider),
    manufacturer: derive(1),
    distributor: derive(2),
    wholesaler: derive(3),
    pharmacy: derive(4),
    sensor: derive(6),
  };
}

function emitProgress(scenario: string, step: DemoStepResult) {
  wsHub.broadcast("DEMO_PROGRESS", { scenario, ...step });
}

export async function runFullJourneyDemo() {
  const { deployments, provider, manufacturer, distributor, wholesaler, pharmacy, sensor } =
    await getDemoSigners();

  const batchAddr = deployments.contracts.BatchManager.address;
  const coldAddr = deployments.contracts.ColdChainMonitor.address;
  const bmRead = BatchManager__factory.connect(batchAddr, provider);

  const steps: DemoStepResult[] = [];
  const nextId = Number(await bmRead.getBatchCount()) + 1;
  const serials = generateUnitSerials(nextId, 12);
  const tree = buildUnitMerkleTree(nextId, serials);
  const now = (await provider.getBlock("latest"))!.timestamp;

  // Step 1: Mint batch
  const bmMfg = BatchManager__factory.connect(batchAddr, manufacturer);
  let tx = await bmMfg.createBatch({
    drugId: 3n,
    mfgDate: BigInt(now - 120),
    expiryDate: BigInt(now + 86400 * 365),
    quantity: 12,
    minTemp: 20,
    maxTemp: 80,
    certificateCID: `bafydevcertdemo${nextId}insulinglargine`,
    unitsMerkleRoot: tree.root,
  });
  await tx.wait();
  const s1: DemoStepResult = {
    step: 1,
    title: "Manufacture & Mint Batch NFT",
    actor: "NovaBio Pharma Labs (Manufacturer)",
    txHash: tx.hash,
    status: "completed",
    detail: `Minted ERC-721 Batch #${nextId} (Insulin glargine 100IU/mL, 12 units, 2–8°C) with Merkle root.`,
  };
  steps.push(s1);
  emitProgress("full-journey", s1);

  // Step 2: QA Approval
  tx = await bmMfg.approveQuality(BigInt(nextId), "");
  await tx.wait();
  const s2: DemoStepResult = {
    step: 2,
    title: "Quality Assurance Approval",
    actor: "NovaBio Pharma Labs (QA)",
    txHash: tx.hash,
    status: "completed",
    detail: `Batch #${nextId} passed USP/GMP CoA release (Manufactured → QualityApproved).`,
  };
  steps.push(s2);
  emitProgress("full-journey", s2);

  // Step 3: Ship to Distributor + IoT cold-chain reading + Accept
  tx = await bmMfg.initiateTransfer(BigInt(nextId), await distributor.getAddress());
  await tx.wait();
  const ccmSensor = ColdChainMonitor__factory.connect(coldAddr, sensor);
  const ts1 = (await provider.getBlock("latest"))!.timestamp;
  const iotTx = await ccmSensor.logTemperature(
    BigInt(nextId),
    43,
    42360100,
    -71058900,
    "Boston Bio-Hub Cold Dock",
    ts1,
  );
  await iotTx.wait();
  const bmDist = BatchManager__factory.connect(batchAddr, distributor);
  tx = await bmDist.acceptTransfer(BigInt(nextId));
  await tx.wait();
  const s3: DemoStepResult = {
    step: 3,
    title: "Distributor Custody & Cold-Chain Telemetry",
    actor: "ColdStream MedLogistics (Distributor)",
    txHash: tx.hash,
    status: "completed",
    detail: `Logged 4.3°C IoT checkpoint and accepted custody (ReceivedByDistributor).`,
  };
  steps.push(s3);
  emitProgress("full-journey", s3);

  // Step 4: Distributor -> Wholesaler
  tx = await bmDist.initiateTransfer(BigInt(nextId), await wholesaler.getAddress());
  await tx.wait();
  const ts2 = (await provider.getBlock("latest"))!.timestamp;
  await (
    await ccmSensor.logTemperature(
      BigInt(nextId),
      49,
      40735700,
      -74172400,
      "Newark Reefer Hub",
      ts2,
    )
  ).wait();
  const bmWhl = BatchManager__factory.connect(batchAddr, wholesaler);
  tx = await bmWhl.acceptTransfer(BigInt(nextId));
  await tx.wait();
  const s4: DemoStepResult = {
    step: 4,
    title: "Wholesaler Custody Handshake",
    actor: "MedLink National Wholesale (Wholesaler)",
    txHash: tx.hash,
    status: "completed",
    detail: `Logged 4.9°C checkpoint and accepted custody (ReceivedByWholesaler).`,
  };
  steps.push(s4);
  emitProgress("full-journey", s4);

  // Step 5: Wholesaler -> Pharmacy
  tx = await bmWhl.initiateTransfer(BigInt(nextId), await pharmacy.getAddress());
  await tx.wait();
  const bmPhm = BatchManager__factory.connect(batchAddr, pharmacy);
  tx = await bmPhm.acceptTransfer(BigInt(nextId));
  await tx.wait();
  const ccmPhm = ColdChainMonitor__factory.connect(coldAddr, pharmacy);
  const ts3 = (await provider.getBlock("latest"))!.timestamp;
  await (
    await ccmPhm.logTemperature(
      BigInt(nextId),
      38,
      37774900,
      -122419400,
      "San Francisco Metro Hospital Fridge #1",
      ts3,
    )
  ).wait();
  const s5: DemoStepResult = {
    step: 5,
    title: "Hospital Pharmacy Receipt",
    actor: "Metro Care Hospital Pharmacy",
    txHash: tx.hash,
    status: "completed",
    detail: `Verified chain provenance, accepted custody (ReceivedByPharmacy), stored at 3.8°C.`,
  };
  steps.push(s5);
  emitProgress("full-journey", s5);

  // Step 6: Dispense 3 Merkle-verified units
  const toDispense = serials.slice(0, 3);
  tx = await bmPhm.dispenseUnits(
    BigInt(nextId),
    toDispense,
    toDispense.map((s) => tree.getProof(s)),
  );
  await tx.wait();
  const s6: DemoStepResult = {
    step: 6,
    title: "Merkle-Verified Patient Dispensing",
    actor: "Metro Care Hospital Pharmacy",
    txHash: tx.hash,
    status: "completed",
    detail: `Dispensed 3 unit serials (${toDispense.join(", ")}) on-chain. 9 units remaining.`,
  };
  steps.push(s6);
  emitProgress("full-journey", s6);

  await chainIndexer.syncOnce();
  await prisma.batch.updateMany({
    where: { batchId: nextId },
    data: { unitSerialsJson: JSON.stringify(serials) },
  });

  return { batchId: nextId, serials, dispensedSerials: toDispense, steps };
}

export async function runColdChainBreachDemo() {
  const { deployments, provider, manufacturer, distributor, sensor } = await getDemoSigners();
  const batchAddr = deployments.contracts.BatchManager.address;
  const coldAddr = deployments.contracts.ColdChainMonitor.address;
  const bmRead = BatchManager__factory.connect(batchAddr, provider);

  const steps: DemoStepResult[] = [];
  const nextId = Number(await bmRead.getBatchCount()) + 1;
  const serials = generateUnitSerials(nextId, 10);
  const tree = buildUnitMerkleTree(nextId, serials);
  const now = (await provider.getBlock("latest"))!.timestamp;

  const bmMfg = BatchManager__factory.connect(batchAddr, manufacturer);
  let tx = await bmMfg.createBatch({
    drugId: 3n,
    mfgDate: BigInt(now - 60),
    expiryDate: BigInt(now + 86400 * 365),
    quantity: 10,
    minTemp: 20,
    maxTemp: 80,
    certificateCID: `bafydevcertbreach${nextId}`,
    unitsMerkleRoot: tree.root,
  });
  await tx.wait();
  await (await bmMfg.approveQuality(BigInt(nextId), "")).wait();
  await (await bmMfg.initiateTransfer(BigInt(nextId), await distributor.getAddress())).wait();

  const s1: DemoStepResult = {
    step: 1,
    title: "Cold-Chain Insulin Batch Dispatched",
    actor: "NovaBio Pharma Labs",
    txHash: tx.hash,
    status: "completed",
    detail: `Batch #${nextId} (2–8°C limit) placed InTransit to ColdStream Logistics.`,
  };
  steps.push(s1);
  emitProgress("cold-chain-breach", s1);

  const ccmSensor = ColdChainMonitor__factory.connect(coldAddr, sensor);
  const ts1 = (await provider.getBlock("latest"))!.timestamp;
  const okTx = await ccmSensor.logTemperature(
    BigInt(nextId),
    45,
    41824000,
    -71412800,
    "Providence Transit Checkpoint",
    ts1,
  );
  await okTx.wait();

  const ts2 = (await provider.getBlock("latest"))!.timestamp;
  const breachTx = await ccmSensor.logTemperature(
    BigInt(nextId),
    154,
    40735700,
    -74172400,
    "Newark Reefer Truck — Compressor Fault",
    ts2,
  );
  await breachTx.wait();

  const s2: DemoStepResult = {
    step: 2,
    title: "Temperature Excursion (15.4°C) Auto-Flagged",
    actor: "IOT-REEFER-SENSOR-01",
    txHash: breachTx.hash,
    status: "danger",
    detail: `ColdChainMonitor detected 15.4°C > 8.0°C max, emitted TemperatureBreach, and automatically FLAGGED Batch #${nextId} on-chain! Transfers & dispensing are now blocked.`,
  };
  steps.push(s2);
  emitProgress("cold-chain-breach", s2);

  await chainIndexer.syncOnce();
  await prisma.batch.updateMany({
    where: { batchId: nextId },
    data: { unitSerialsJson: JSON.stringify(serials) },
  });

  return { batchId: nextId, steps };
}

export async function runRecallDemo(targetBatchId?: number) {
  const { deployments, provider, admin, manufacturer } = await getDemoSigners();
  const batchAddr = deployments.contracts.BatchManager.address;
  const bmRead = BatchManager__factory.connect(batchAddr, provider);
  const steps: DemoStepResult[] = [];

  let batchId = targetBatchId;
  if (!batchId) {
    // Create a fresh batch to demonstrate clean recall + acknowledgement
    const nextId = Number(await bmRead.getBatchCount()) + 1;
    const serials = generateUnitSerials(nextId, 8);
    const tree = buildUnitMerkleTree(nextId, serials);
    const now = (await provider.getBlock("latest"))!.timestamp;
    const bmMfg = BatchManager__factory.connect(batchAddr, manufacturer);
    const createTx = await bmMfg.createBatch({
      drugId: 2n,
      mfgDate: BigInt(now - 60),
      expiryDate: BigInt(now + 86400 * 365),
      quantity: 8,
      minTemp: 150,
      maxTemp: 250,
      certificateCID: `bafydevcertrecall${nextId}`,
      unitsMerkleRoot: tree.root,
    });
    await createTx.wait();
    batchId = nextId;
    await chainIndexer.syncOnce();
    await prisma.batch.updateMany({
      where: { batchId },
      data: { unitSerialsJson: JSON.stringify(serials) },
    });
  }

  const bmAdmin = BatchManager__factory.connect(batchAddr, admin);
  const recallTx = await bmAdmin.recallBatch(
    BigInt(batchId),
    "Class I Regulatory Recall — Stability Assay Deviation",
  );
  await recallTx.wait();
  const s1: DemoStepResult = {
    step: 1,
    title: "Regulator Issued On-Chain Recall",
    actor: "FDA National Regulatory Authority (Admin)",
    txHash: recallTx.hash,
    status: "danger",
    detail: `Batch #${batchId} permanently transitioned to Recalled. All transfers and dispensing are halted.`,
  };
  steps.push(s1);
  emitProgress("recall", s1);

  const bmMfg = BatchManager__factory.connect(batchAddr, manufacturer);
  const ackTx = await bmMfg.acknowledgeRecall(BigInt(batchId));
  await ackTx.wait();
  const s2: DemoStepResult = {
    step: 2,
    title: "Stakeholder Recall Acknowledgement",
    actor: "NovaBio Pharma Labs",
    txHash: ackTx.hash,
    status: "completed",
    detail: `Holder acknowledged Batch #${batchId} recall on-chain for audit compliance.`,
  };
  steps.push(s2);
  emitProgress("recall", s2);

  await chainIndexer.syncOnce();
  return { batchId, steps };
}

export async function runCounterfeitScanDemo() {
  const { deployments, provider } = await getDemoSigners();
  const bm = BatchManager__factory.connect(deployments.contracts.BatchManager.address, provider);
  const fakeBatchId = 999888;
  const result = await bm.verifyBatch(BigInt(fakeBatchId));

  const scan = await prisma.scanEvent.create({
    data: {
      batchIdInput: String(fakeBatchId),
      unitSerial: "PHC-FAKE-999888-U0001",
      verdict: "SUSPICIOUS",
      suspicious: true,
      reason: "Batch ID does not exist on the PharmaChain blockchain — suspected counterfeit packaging.",
      locationHint: "Consumer Mobile QR Verification",
    },
  });

  const notif = await prisma.notification.create({
    data: {
      targetRole: "Admin",
      severity: "danger",
      title: "Suspicious Counterfeit Scan Detected",
      message: `Unregistered Batch #${fakeBatchId} (serial PHC-FAKE-999888-U0001) scanned by consumer.`,
    },
  });
  wsHub.broadcast("NOTIFICATION", notif);

  const step: DemoStepResult = {
    step: 1,
    title: "Counterfeit QR Verification Blocked",
    actor: "Public Consumer (No Wallet)",
    status: "danger",
    detail: `verifyBatch(${fakeBatchId}) returned exists=${result.exists}, authentic=${result.authentic}. Logged suspicious scan #${scan.id} and alerted Regulator.`,
  };
  emitProgress("counterfeit", step);

  return { fakeBatchId, exists: result.exists, authentic: result.authentic, scanId: scan.id, steps: [step] };
}

export async function sendSimulatedIotReading(params: {
  batchId: number;
  tempC: number;
  lat: number;
  lng: number;
  locationLabel: string;
}) {
  const { deployments, provider, sensor, admin } = await getDemoSigners();
  const coldAddr = deployments.contracts.ColdChainMonitor.address;
  const batchAddr = deployments.contracts.BatchManager.address;
  const bm = BatchManager__factory.connect(batchAddr, provider);
  const [currentOwner, pendingReceiver] = await bm.getBatchOwnerAndPending(BigInt(params.batchId));

  // Use registered IoT sensor if distributor owns/receives it, otherwise use currentOwner/admin unlocked signer
  const distAddr = deployments.demoAccounts.distributor?.address.toLowerCase();
  const useSensor =
    currentOwner.toLowerCase() === distAddr || pendingReceiver.toLowerCase() === distAddr;
  const signer = useSensor ? sensor : admin;

  const ccm = ColdChainMonitor__factory.connect(coldAddr, signer);
  const ts = (await provider.getBlock("latest"))!.timestamp;

  const tx = await ccm.logTemperature(
    BigInt(params.batchId),
    Math.round(params.tempC * 10),
    Math.round(params.lat * 1e6),
    Math.round(params.lng * 1e6),
    params.locationLabel,
    ts,
  );
  const receipt = await tx.wait();
  await chainIndexer.syncOnce();

  return {
    txHash: receipt?.hash || tx.hash,
    recorder: await signer.getAddress(),
    batchId: params.batchId,
    tempC: params.tempC,
    locationLabel: params.locationLabel,
  };
}
