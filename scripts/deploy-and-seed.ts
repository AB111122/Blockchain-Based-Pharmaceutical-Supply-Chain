import fs from "fs";
import path from "path";
import { ethers, network } from "hardhat";
import { buildUnitMerkleTree, generateUnitSerials } from "../shared/merkle";
import {
  RoleRegistry,
  DrugRegistry,
  BatchManager,
  ColdChainMonitor,
} from "../shared/typechain-types";

const ParticipantRole = {
  None: 0,
  Admin: 1,
  Manufacturer: 2,
  Distributor: 3,
  Wholesaler: 4,
  Pharmacy: 5,
} as const;

async function main() {
  const signers = await ethers.getSigners();
  let [admin, manufacturer, distributor, wholesaler, pharmacy, consumer, sensor, pendingApplicant] =
    signers;

  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  console.log(`\n🚀 Deploying PharmaChain to ${network.name} (chainId: ${chainId})`);
  console.log(`   Admin / Regulator: ${admin.address}`);

  // On live testnets (e.g. Sepolia), derive the 7 demo role wallets from DEMO_MNEMONIC if configured
  const demoMnemonic = (process.env.DEMO_MNEMONIC || "").trim();
  if (chainId !== 31337 && demoMnemonic && !manufacturer) {
    const derive = (idx: number) =>
      ethers.HDNodeWallet.fromPhrase(demoMnemonic, undefined, `m/44'/60'/0'/0/${idx}`).connect(
        ethers.provider,
      );
    manufacturer = derive(1) as unknown as typeof admin;
    distributor = derive(2) as unknown as typeof admin;
    wholesaler = derive(3) as unknown as typeof admin;
    pharmacy = derive(4) as unknown as typeof admin;
    consumer = derive(5) as unknown as typeof admin;
    sensor = derive(6) as unknown as typeof admin;
    pendingApplicant = derive(7) as unknown as typeof admin;

    const targetGas = ethers.parseEther("0.008");
    for (const acc of [manufacturer, distributor, wholesaler, pharmacy, sensor, pendingApplicant]) {
      const bal = await ethers.provider.getBalance(acc.address);
      if (bal < targetGas) {
        const tx = await admin.sendTransaction({ to: acc.address, value: targetGas - bal });
        await tx.wait();
      }
    }
  }

  // Ensure the 6 primary demo accounts + sensor have sufficient ETH on local/dev networks
  if (chainId === 31337) {
    const minBalance = ethers.parseEther("5");
    for (const acc of [manufacturer, distributor, wholesaler, pharmacy, consumer, sensor, pendingApplicant]) {
      if (!acc) continue;
      const bal = await ethers.provider.getBalance(acc.address);
      if (bal < minBalance) {
        const tx = await admin.sendTransaction({ to: acc.address, value: ethers.parseEther("10") });
        await tx.wait();
      }
    }
  }

  const deployBlock = await ethers.provider.getBlockNumber();

  // 1. Deploy RoleRegistry
  const RoleRegistryFactory = await ethers.getContractFactory("RoleRegistry");
  const roleRegistry = (await RoleRegistryFactory.deploy(
    admin.address,
    "FDA National Regulatory Authority",
    "REG-FDA-0001",
    "Silver Spring, MD, USA",
  )) as unknown as RoleRegistry;
  await roleRegistry.waitForDeployment();
  const roleRegistryAddr = await roleRegistry.getAddress();

  // 2. Deploy DrugRegistry
  const DrugRegistryFactory = await ethers.getContractFactory("DrugRegistry");
  const drugRegistry = (await DrugRegistryFactory.deploy(
    roleRegistryAddr,
  )) as unknown as DrugRegistry;
  await drugRegistry.waitForDeployment();
  const drugRegistryAddr = await drugRegistry.getAddress();

  // 3. Deploy BatchManager
  const BatchManagerFactory = await ethers.getContractFactory("BatchManager");
  const batchManager = (await BatchManagerFactory.deploy(
    roleRegistryAddr,
    drugRegistryAddr,
  )) as unknown as BatchManager;
  await batchManager.waitForDeployment();
  const batchManagerAddr = await batchManager.getAddress();

  // 4. Deploy ColdChainMonitor
  const ColdChainMonitorFactory = await ethers.getContractFactory("ColdChainMonitor");
  const coldChainMonitor = (await ColdChainMonitorFactory.deploy(
    roleRegistryAddr,
    batchManagerAddr,
  )) as unknown as ColdChainMonitor;
  await coldChainMonitor.waitForDeployment();
  const coldChainMonitorAddr = await coldChainMonitor.getAddress();

  // 5. Wire ColdChainMonitor into BatchManager
  await (await batchManager.connect(admin).setColdChainMonitor(coldChainMonitorAddr)).wait();

  console.log(`✅ RoleRegistry:      ${roleRegistryAddr}`);
  console.log(`✅ DrugRegistry:      ${drugRegistryAddr}`);
  console.log(`✅ BatchManager:      ${batchManagerAddr}`);
  console.log(`✅ ColdChainMonitor:  ${coldChainMonitorAddr}`);

  const seededBatches: Record<string, { serials: string[]; merkleRoot: string }> = {};

  // Seed participants, drugs, sensor, and sample batches when multiple signers exist (localhost/hardhat)
  if (manufacturer && distributor && wholesaler && pharmacy) {
    console.log("\n👥 Registering supply-chain participants...");
    await (
      await roleRegistry
        .connect(admin)
        .registerParticipant(
          manufacturer.address,
          "NovaBio Pharma Labs",
          "MFG-US-2026-001",
          ParticipantRole.Manufacturer,
          "Boston, MA, USA",
        )
    ).wait();

    await (
      await roleRegistry
        .connect(admin)
        .registerParticipant(
          distributor.address,
          "ColdStream MedLogistics",
          "DST-US-2026-002",
          ParticipantRole.Distributor,
          "Newark, NJ, USA",
        )
    ).wait();

    await (
      await roleRegistry
        .connect(admin)
        .registerParticipant(
          wholesaler.address,
          "MedLink National Wholesale",
          "WHL-US-2026-003",
          ParticipantRole.Wholesaler,
          "Chicago, IL, USA",
        )
    ).wait();

    await (
      await roleRegistry
        .connect(admin)
        .registerParticipant(
          pharmacy.address,
          "Metro Care Hospital Pharmacy",
          "PHM-US-2026-004",
          ParticipantRole.Pharmacy,
          "San Francisco, CA, USA",
        )
    ).wait();

    if (sensor) {
      await (
        await coldChainMonitor
          .connect(admin)
          .registerSensor(sensor.address, "IOT-REEFER-SENSOR-01", distributor.address)
      ).wait();
    }

    if (pendingApplicant) {
      await (
        await roleRegistry
          .connect(pendingApplicant)
          .requestRegistration(
            "Apex Regional Pharmacy",
            "PHM-TX-2026-088",
            ParticipantRole.Pharmacy,
            "Austin, TX, USA",
          )
      ).wait();
    }

    console.log("💊 Registering pharmaceutical catalog...");
    const drugs = [
      {
        name: "Paracetamol 500mg",
        genericName: "Acetaminophen",
        dosageForm: "Film-Coated Tablet",
        strength: "500mg",
        storageConditions: "15°C to 25°C — Dry Ambient Storage",
        approvalNo: "NDA-2026-PARA-500",
        atcCode: "N02BE01",
      },
      {
        name: "Amoxicillin 250mg",
        genericName: "Amoxicillin Trihydrate",
        dosageForm: "Hard Gelatin Capsule",
        strength: "250mg",
        storageConditions: "15°C to 25°C — Moisture Protected",
        approvalNo: "NDA-2026-AMOX-250",
        atcCode: "J01CA04",
      },
      {
        name: "Insulin glargine 100IU/mL",
        genericName: "Insulin glargine (rDNA origin)",
        dosageForm: "Pre-Filled Injection Pen",
        strength: "100IU/mL",
        storageConditions: "2°C to 8°C — Strict Cold Chain Refrigerated",
        approvalNo: "BLA-2026-INS-100",
        atcCode: "A10AE04",
      },
      {
        name: "Azithromycin 500mg",
        genericName: "Azithromycin Dihydrate",
        dosageForm: "Tablet",
        strength: "500mg",
        storageConditions: "15°C to 30°C — Controlled Room Temperature",
        approvalNo: "NDA-2026-AZIT-500",
        atcCode: "J01FA10",
      },
    ];

    for (const d of drugs) {
      await (await drugRegistry.connect(manufacturer).registerDrug(d)).wait();
    }

    console.log("📦 Minting seeded batches and executing real supply-chain transactions...");
    const latestBlock = await ethers.provider.getBlock("latest");
    const now = latestBlock ? latestBlock.timestamp : Math.floor(Date.now() / 1000);

    // Batch 1: Insulin glargine 100IU/mL (2-8C) -> Full journey to Pharmacy, 4 units dispensed
    const b1Serials = generateUnitSerials(1, 20);
    const b1Tree = buildUnitMerkleTree(1, b1Serials);
    seededBatches["1"] = { serials: b1Serials, merkleRoot: b1Tree.root };

    await (
      await batchManager.connect(manufacturer).createBatch({
        drugId: 3n,
        mfgDate: BigInt(now - 86400 * 5),
        expiryDate: BigInt(now + 86400 * 365),
        quantity: 20,
        minTemp: 20, // 2.0C
        maxTemp: 80, // 8.0C
        certificateCID: "bafydevcert0001insulinglarginecoa2026verified",
        unitsMerkleRoot: b1Tree.root,
      })
    ).wait();
    await (await batchManager.connect(manufacturer).approveQuality(1n, "")).wait();
    await (await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address)).wait();

    const ts1 = (await ethers.provider.getBlock("latest"))!.timestamp;
    await (
      await coldChainMonitor
        .connect(sensor || distributor)
        .logTemperature(1n, 42, 42360100, -71058900, "Boston BioManufacturing Cold Dock", ts1)
    ).wait();
    await (await batchManager.connect(distributor).acceptTransfer(1n)).wait();

    const ts2 = (await ethers.provider.getBlock("latest"))!.timestamp;
    await (
      await coldChainMonitor
        .connect(sensor || distributor)
        .logTemperature(1n, 47, 40735700, -74172400, "Newark Regional Cold-Chain Hub", ts2)
    ).wait();
    await (await batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address)).wait();
    await (await batchManager.connect(wholesaler).acceptTransfer(1n)).wait();

    const ts3 = (await ethers.provider.getBlock("latest"))!.timestamp;
    await (
      await coldChainMonitor
        .connect(wholesaler)
        .logTemperature(1n, 51, 41878100, -87629800, "Chicago MedLink Reefer Vault", ts3)
    ).wait();
    await (await batchManager.connect(wholesaler).initiateTransfer(1n, pharmacy.address)).wait();
    await (await batchManager.connect(pharmacy).acceptTransfer(1n)).wait();

    const ts4 = (await ethers.provider.getBlock("latest"))!.timestamp;
    await (
      await coldChainMonitor
        .connect(pharmacy)
        .logTemperature(1n, 39, 37774900, -122419400, "San Francisco Metro Hospital Fridge #2", ts4)
    ).wait();

    const dispenseSet = b1Serials.slice(0, 4);
    await (
      await batchManager
        .connect(pharmacy)
        .dispenseUnits(
          1n,
          dispenseSet,
          dispenseSet.map((s) => b1Tree.getProof(s)),
        )
    ).wait();

    // Batch 2: Paracetamol 500mg -> InTransit Manufacturer -> Distributor
    const b2Serials = generateUnitSerials(2, 50);
    const b2Tree = buildUnitMerkleTree(2, b2Serials);
    seededBatches["2"] = { serials: b2Serials, merkleRoot: b2Tree.root };

    await (
      await batchManager.connect(manufacturer).createBatch({
        drugId: 1n,
        mfgDate: BigInt(now - 86400 * 3),
        expiryDate: BigInt(now + 86400 * 540),
        quantity: 50,
        minTemp: 150, // 15.0C
        maxTemp: 250, // 25.0C
        certificateCID: "bafydevcert0002paracetamol500coa2026verified",
        unitsMerkleRoot: b2Tree.root,
      })
    ).wait();
    await (await batchManager.connect(manufacturer).approveQuality(2n, "")).wait();
    await (await batchManager.connect(manufacturer).initiateTransfer(2n, distributor.address)).wait();
    const ts5 = (await ethers.provider.getBlock("latest"))!.timestamp;
    await (
      await coldChainMonitor
        .connect(sensor || distributor)
        .logTemperature(2n, 212, 41308300, -72927900, "I-95 Corridor Checkpoint, New Haven CT", ts5)
    ).wait();

    // Batch 3: Amoxicillin 250mg -> ReceivedByDistributor (ready to ship to Wholesaler)
    const b3Serials = generateUnitSerials(3, 30);
    const b3Tree = buildUnitMerkleTree(3, b3Serials);
    seededBatches["3"] = { serials: b3Serials, merkleRoot: b3Tree.root };

    await (
      await batchManager.connect(manufacturer).createBatch({
        drugId: 2n,
        mfgDate: BigInt(now - 86400 * 2),
        expiryDate: BigInt(now + 86400 * 420),
        quantity: 30,
        minTemp: 150,
        maxTemp: 250,
        certificateCID: "bafydevcert0003amoxicillin250coa2026verified",
        unitsMerkleRoot: b3Tree.root,
      })
    ).wait();
    await (await batchManager.connect(manufacturer).approveQuality(3n, "")).wait();
    await (await batchManager.connect(manufacturer).initiateTransfer(3n, distributor.address)).wait();
    await (await batchManager.connect(distributor).acceptTransfer(3n)).wait();
    const ts6 = (await ethers.provider.getBlock("latest"))!.timestamp;
    await (
      await coldChainMonitor
        .connect(distributor)
        .logTemperature(3n, 204, 40735700, -74172400, "Newark Climate-Controlled Bay B", ts6)
    ).wait();

    // Batch 4: Azithromycin 500mg -> QualityApproved at Manufacturer
    const b4Serials = generateUnitSerials(4, 25);
    const b4Tree = buildUnitMerkleTree(4, b4Serials);
    seededBatches["4"] = { serials: b4Serials, merkleRoot: b4Tree.root };

    await (
      await batchManager.connect(manufacturer).createBatch({
        drugId: 4n,
        mfgDate: BigInt(now - 86400),
        expiryDate: BigInt(now + 86400 * 730),
        quantity: 25,
        minTemp: 150,
        maxTemp: 300,
        certificateCID: "bafydevcert0004azithromycin500coa2026verified",
        unitsMerkleRoot: b4Tree.root,
      })
    ).wait();
    await (await batchManager.connect(manufacturer).approveQuality(4n, "")).wait();
  }

  // Load compiled ABIs so shared/deployments.json is completely self-contained
  const root = path.resolve(__dirname, "..");
  const loadAbi = (name: string) => {
    const p = path.join(root, "artifacts", "contracts", `${name}.sol`, `${name}.json`);
    return JSON.parse(fs.readFileSync(p, "utf8")).abi;
  };

  const deploymentPayload = {
    network: network.name,
    chainId,
    deployedAt: new Date().toISOString(),
    deployBlock,
    contracts: {
      RoleRegistry: { address: roleRegistryAddr, abi: loadAbi("RoleRegistry") },
      DrugRegistry: { address: drugRegistryAddr, abi: loadAbi("DrugRegistry") },
      BatchManager: { address: batchManagerAddr, abi: loadAbi("BatchManager") },
      ColdChainMonitor: { address: coldChainMonitorAddr, abi: loadAbi("ColdChainMonitor") },
    },
    demoAccounts: {
      admin: { address: admin.address, role: "Admin", name: "FDA National Regulatory Authority" },
      manufacturer: manufacturer
        ? { address: manufacturer.address, role: "Manufacturer", name: "NovaBio Pharma Labs" }
        : null,
      distributor: distributor
        ? { address: distributor.address, role: "Distributor", name: "ColdStream MedLogistics" }
        : null,
      wholesaler: wholesaler
        ? { address: wholesaler.address, role: "Wholesaler", name: "MedLink National Wholesale" }
        : null,
      pharmacy: pharmacy
        ? { address: pharmacy.address, role: "Pharmacy", name: "Metro Care Hospital Pharmacy" }
        : null,
      consumer: consumer
        ? { address: consumer.address, role: "Consumer", name: "Public Patient / Verifier" }
        : null,
      sensor: sensor
        ? { address: sensor.address, role: "Sensor", name: "IOT-REEFER-SENSOR-01" }
        : null,
      pendingApplicant: pendingApplicant
        ? { address: pendingApplicant.address, role: "Pending", name: "Apex Regional Pharmacy" }
        : null,
    },
    seededBatches,
  };

  const sharedDir = path.join(root, "shared");
  fs.mkdirSync(sharedDir, { recursive: true });
  fs.writeFileSync(
    path.join(sharedDir, "deployments.json"),
    JSON.stringify(deploymentPayload, null, 2),
  );

  // Also mirror deployments.json into frontend/src/generated/deployments.json for Vite static bundling
  const feGenDir = path.join(root, "frontend", "src", "generated");
  fs.mkdirSync(feGenDir, { recursive: true });
  fs.writeFileSync(
    path.join(feGenDir, "deployments.json"),
    JSON.stringify(deploymentPayload, null, 2),
  );

  console.log(`\n📄 Deployment manifest written to shared/deployments.json`);
  console.log(`✨ Seed complete: 4 drugs, 4 batches, 6 demo accounts + 1 sensor + 1 pending applicant.\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
