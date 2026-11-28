import { expect } from "chai";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { BatchStatus, deploySystemFixture } from "./helpers";
import { buildUnitMerkleTree, generateUnitSerials } from "../shared/merkle";

describe("End-to-End Pharmaceutical Supply Chain Journey", () => {
  it("traces a refrigerated insulin batch from manufacturer to patient verification and unit dispensing", async () => {
    const {
      drugRegistry,
      batchManager,
      coldChainMonitor,
      admin,
      manufacturer,
      distributor,
      wholesaler,
      pharmacy,
      sensor,
    } = await loadFixture(deploySystemFixture);

    // 1. Manufacturer registers Insulin glargine 100IU/mL
    await drugRegistry.connect(manufacturer).registerDrug({
      name: "Insulin glargine 100IU/mL",
      genericName: "Insulin glargine",
      dosageForm: "Pre-filled Pen",
      strength: "100IU/mL",
      storageConditions: "Refrigerated 2C - 8C",
      approvalNo: "BLA-2026-INS-99",
      atcCode: "A10AE04",
    });

    // 2. Register IoT sensor for distributor
    await coldChainMonitor
      .connect(admin)
      .registerSensor(sensor.address, "REEFER-IOT-42", distributor.address);

    // 3. Manufacturer builds Merkle tree for 10 units and mints Batch #1
    const now = await time.latest();
    const serials = generateUnitSerials(1, 10);
    const tree = buildUnitMerkleTree(1, serials);

    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 60),
      expiryDate: BigInt(now + 86400 * 180),
      quantity: 10,
      minTemp: 20, // 2.0 C
      maxTemp: 80, // 8.0 C
      certificateCID: "bafybeihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku",
      unitsMerkleRoot: tree.root,
    });

    // 4. QA approves batch
    await batchManager.connect(manufacturer).approveQuality(1n, "");

    // 5. Manufacturer -> Distributor with cold-chain logging
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await coldChainMonitor
      .connect(sensor)
      .logTemperature(1n, 42, 42360100, -71058900, "Boston Pharma Loading Dock", await time.latest());
    await batchManager.connect(distributor).acceptTransfer(1n);

    // 6. Distributor -> Wholesaler
    await coldChainMonitor
      .connect(sensor)
      .logTemperature(1n, 48, 40735700, -74172400, "Newark Cold Hub", await time.latest());
    await batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address);
    await batchManager.connect(wholesaler).acceptTransfer(1n);

    // 7. Wholesaler -> Pharmacy
    await coldChainMonitor
      .connect(wholesaler)
      .logTemperature(1n, 51, 41878100, -87629800, "Chicago MedLink Depot", await time.latest());
    await batchManager.connect(wholesaler).initiateTransfer(1n, pharmacy.address);
    await batchManager.connect(pharmacy).acceptTransfer(1n);

    // 8. Pharmacy verifies batch & dispenses 4 units to patients
    const verifyBefore = await batchManager.verifyBatch(1n);
    expect(verifyBefore.exists).to.equal(true);
    expect(verifyBefore.authentic).to.equal(true);
    expect(verifyBefore.owner).to.equal(pharmacy.address);
    expect(verifyBefore.status).to.equal(BatchStatus.ReceivedByPharmacy);
    expect(verifyBefore.isExpired).to.equal(false);
    expect(verifyBefore.isRecalled).to.equal(false);

    const dispenseBatch = serials.slice(0, 4);
    await batchManager
      .connect(pharmacy)
      .dispenseUnits(
        1n,
        dispenseBatch,
        dispenseBatch.map((s) => tree.getProof(s)),
      );

    // 9. Consumer verifies dispensed unit vs undispensed unit (read-only)
    const [valid0, dispensed0] = await batchManager.verifyUnit(
      1n,
      serials[0],
      tree.getProof(serials[0]),
    );
    expect(valid0).to.equal(true);
    expect(dispensed0).to.equal(true);

    const [valid9, dispensed9] = await batchManager.verifyUnit(
      1n,
      serials[9],
      tree.getProof(serials[9]),
    );
    expect(valid9).to.equal(true);
    expect(dispensed9).to.equal(false);

    // Full history has all transitions recorded
    const history = await batchManager.getBatchHistory(1n, 0, 20);
    expect(history.length).to.equal(9);
    expect(history[0].status).to.equal(BatchStatus.Manufactured);
    expect(history[history.length - 1].status).to.equal(BatchStatus.PartiallyDispensed);
    expect(await coldChainMonitor.getTemperatureLogCount(1n)).to.equal(3n);
  });
});
