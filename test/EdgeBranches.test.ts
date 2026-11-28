import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { BatchStatus, deploySystemFixture, ParticipantRole } from "./helpers";
import { buildUnitMerkleTree, generateUnitSerials } from "../shared/merkle";

describe("Comprehensive Branch & Revert Coverage", () => {
  async function baseFixture() {
    const ctx = await deploySystemFixture();
    await ctx.drugRegistry.connect(ctx.manufacturer).registerDrug({
      name: "Insulin glargine 100IU/mL",
      genericName: "Insulin glargine",
      dosageForm: "Pen",
      strength: "100IU/mL",
      storageConditions: "2C-8C",
      approvalNo: "BLA-EDGE-01",
      atcCode: "A10AE04",
    });
    const now = await time.latest();
    const serials = generateUnitSerials(1, 6);
    const tree = buildUnitMerkleTree(1, serials);
    await ctx.batchManager.connect(ctx.manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 20),
      expiryDate: BigInt(now + 1000),
      quantity: 6,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-edge-1",
      unitsMerkleRoot: tree.root,
    });
    return { ...ctx, now, serials, tree };
  }

  it("covers remaining RoleRegistry branches (pause guards, approved duplicate request, role mismatch)", async () => {
    const { roleRegistry, admin, manufacturer, distributor, other } = await loadFixture(baseFixture);

    await expect(roleRegistry.connect(manufacturer).pause()).to.be.revertedWithCustomError(
      roleRegistry,
      "Unauthorized",
    );
    await expect(roleRegistry.connect(manufacturer).unpause()).to.be.revertedWithCustomError(
      roleRegistry,
      "Unauthorized",
    );
    expect(
      await roleRegistry.isApprovedWithRole(manufacturer.address, ParticipantRole.Pharmacy),
    ).to.equal(false);
    expect(await roleRegistry.isApprovedWithRole(other.address, ParticipantRole.Pharmacy)).to.equal(
      false,
    );

    // Approved participant calling requestRegistration reverts
    await expect(
      roleRegistry
        .connect(manufacturer)
        .requestRegistration("Dup", "LIC", ParticipantRole.Distributor, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantAlreadyExists");

    // Admin registering a pending wallet reverts
    await roleRegistry
      .connect(other)
      .requestRegistration("Pending", "LIC-P", ParticipantRole.Pharmacy, "LA");
    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(other.address, "Dup", "LIC", ParticipantRole.Pharmacy, "LA"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantAlreadyExists");

    // Non-admin approve/reject/revoke
    await expect(
      roleRegistry.connect(distributor).approveParticipant(other.address),
    ).to.be.revertedWithCustomError(roleRegistry, "Unauthorized");
    await expect(
      roleRegistry.connect(distributor).rejectParticipant(other.address, "No"),
    ).to.be.revertedWithCustomError(roleRegistry, "Unauthorized");
    await expect(
      roleRegistry.connect(distributor).revokeParticipant(manufacturer.address, "No"),
    ).to.be.revertedWithCustomError(roleRegistry, "Unauthorized");

    // Paused guards on admin functions
    await roleRegistry.connect(admin).pause();
    await expect(
      roleRegistry.connect(admin).approveParticipant(other.address),
    ).to.be.revertedWithCustomError(roleRegistry, "EnforcedPause");
    await expect(
      roleRegistry.connect(admin).rejectParticipant(other.address, "No"),
    ).to.be.revertedWithCustomError(roleRegistry, "EnforcedPause");
    await expect(
      roleRegistry.connect(admin).revokeParticipant(manufacturer.address, "No"),
    ).to.be.revertedWithCustomError(roleRegistry, "EnforcedPause");
    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(other.address, "X", "L", ParticipantRole.Pharmacy, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "EnforcedPause");
    await roleRegistry.connect(admin).unpause();
  });

  it("covers remaining ColdChainMonitor branches (too-cold breach, re-registration, org mismatch, pause)", async () => {
    const { coldChainMonitor, batchManager, admin, manufacturer, wholesaler, sensor, other } =
      await loadFixture(baseFixture);

    await expect(coldChainMonitor.connect(manufacturer).pause()).to.be.revertedWithCustomError(
      coldChainMonitor,
      "Unauthorized",
    );
    await expect(
      coldChainMonitor.connect(admin).registerSensor(sensor.address, "S1", ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(coldChainMonitor, "ZeroAddress");
    await expect(
      coldChainMonitor.connect(other).registerSensor(sensor.address, "S1", other.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "Unauthorized");
    await expect(
      coldChainMonitor.connect(admin).revokeSensor(other.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "SensorNotFound");

    // Register sensor for wholesaler (not owner of batch 1), verify rejected on batch 1
    await coldChainMonitor
      .connect(admin)
      .registerSensor(sensor.address, "IOT-WHL", wholesaler.address);
    const ts = await time.latest();
    await expect(
      coldChainMonitor.connect(sensor).logTemperature(1n, 50, 0, 0, "Wrong org", ts),
    ).to.be.revertedWithCustomError(coldChainMonitor, "UnauthorizedTemperatureRecorder");

    // Revoke and re-register sensor under admin (tests isNew == false branch + admin-owned sensor)
    await coldChainMonitor.connect(admin).revokeSensor(sensor.address);
    await coldChainMonitor.connect(admin).registerSensor(sensor.address, "IOT-REG", admin.address);

    // Too-cold breach (-5.0 C < 2.0 C minTemp)
    await expect(
      coldChainMonitor.connect(sensor).logTemperature(1n, -50, 0, 0, "Sub-zero fault", ts),
    )
      .to.emit(coldChainMonitor, "TemperatureBreach")
      .and.to.emit(batchManager, "BatchFlagged");

    // Pause guards on sensor management
    await coldChainMonitor.connect(admin).pause();
    await expect(
      coldChainMonitor.connect(admin).registerSensor(other.address, "X", admin.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "EnforcedPause");
    await expect(
      coldChainMonitor.connect(admin).revokeSensor(sensor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "EnforcedPause");
    await coldChainMonitor.connect(admin).unpause();
  });

  it("covers remaining BatchManager branches (expired/flagged/recalled transfer & dispense guards, views, pause)", async () => {
    const {
      batchManager,
      roleRegistry,
      admin,
      manufacturer,
      distributor,
      wholesaler,
      pharmacy,
      serials,
      tree,
    } = await loadFixture(baseFixture);

    // Non-existent batch reverts
    await expect(batchManager.getBatch(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.connect(admin).flagBatch(999n, "X")).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );

    // Non-admin pause/unpause
    await expect(batchManager.connect(manufacturer).pause()).to.be.revertedWithCustomError(
      batchManager,
      "Unauthorized",
    );

    // Approve quality by Admin
    await batchManager.connect(admin).approveQuality(1n, "");

    // Initiate transfer -> flag while InTransit -> cancelTransfer & acceptTransfer revert BatchIsFlagged
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    const pending = await batchManager.getPendingTransfer(1n);
    expect(pending.active).to.equal(true);
    expect(pending.to).to.equal(distributor.address);

    await batchManager.connect(admin).flagBatch(1n, "Transit anomaly");
    await expect(batchManager.connect(manufacturer).cancelTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchIsFlagged",
    );
    await expect(batchManager.connect(distributor).acceptTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchIsFlagged",
    );

    // Resolve flag -> resume InTransit -> accept by distributor -> wholesaler -> pharmacy
    await batchManager.connect(admin).resolveFlag(1n, true, "Cleared");
    await batchManager.connect(distributor).acceptTransfer(1n);
    await batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address);
    await batchManager.connect(wholesaler).acceptTransfer(1n);
    await batchManager.connect(wholesaler).initiateTransfer(1n, pharmacy.address);
    await batchManager.connect(pharmacy).acceptTransfer(1n);

    // Reject transfer when no active transfer
    await expect(
      batchManager.connect(pharmacy).rejectTransfer(1n, "None"),
    ).to.be.revertedWithCustomError(batchManager, "NoActiveTransfer");

    // Pharmacy flagged -> dispenseUnits reverts BatchIsFlagged
    await batchManager.connect(admin).flagBatch(1n, "Check fridge");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[0]], [tree.getProof(serials[0])]),
    ).to.be.revertedWithCustomError(batchManager, "BatchIsFlagged");
    await batchManager.connect(admin).resolveFlag(1n, true, "Fridge OK");

    // Two consecutive partial dispenses (ReceivedByPharmacy -> PartiallyDispensed -> PartiallyDispensed)
    await batchManager.connect(pharmacy).dispenseUnits(1n, [serials[0]], [tree.getProof(serials[0])]);
    await batchManager.connect(pharmacy).dispenseUnits(1n, [serials[1]], [tree.getProof(serials[1])]);
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.PartiallyDispensed);

    // Revoke pharmacy -> dispenseUnits reverts Unauthorized
    await roleRegistry.connect(admin).revokeParticipant(pharmacy.address, "Audit");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[2]], [tree.getProof(serials[2])]),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");
    await roleRegistry
      .connect(admin)
      .registerParticipant(
        pharmacy.address,
        "Metro Care Hospital Pharmacy",
        "PHM-2026-004",
        ParticipantRole.Pharmacy,
        "SF",
      );

    // Advance time past expiry -> dispenseUnits reverts BatchAlreadyExpired
    await time.increase(2000);
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[2]], [tree.getProof(serials[2])]),
    ).to.be.revertedWithCustomError(batchManager, "BatchAlreadyExpired");

    // Create batch 2 to test transfer on expired, recalled, and revoked sender
    const now2 = await time.latest();
    const s2 = generateUnitSerials(2, 2);
    const t2 = buildUnitMerkleTree(2, s2);
    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now2 - 10),
      expiryDate: BigInt(now2 + 100),
      quantity: 2,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-edge-2",
      unitsMerkleRoot: t2.root,
    });
    await batchManager.connect(manufacturer).approveQuality(2n, "");

    // Revoked sender cannot initiateTransfer
    await roleRegistry.connect(admin).revokeParticipant(manufacturer.address, "Temp");
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(2n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "ParticipantNotApproved");
    await roleRegistry
      .connect(admin)
      .registerParticipant(
        manufacturer.address,
        "NovaBio Pharma Labs",
        "MFG-2026-001",
        ParticipantRole.Manufacturer,
        "Boston",
      );

    // Initiate transfer then expire before acceptance -> acceptTransfer reverts BatchAlreadyExpired
    await batchManager.connect(manufacturer).initiateTransfer(2n, distributor.address);
    await time.increase(200);
    await expect(batchManager.connect(distributor).acceptTransfer(2n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchAlreadyExpired",
    );
    await batchManager.connect(manufacturer).cancelTransfer(2n);
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(2n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "BatchAlreadyExpired");

    // Recall batch 2 -> initiateTransfer reverts BatchIsRecalled
    await batchManager.connect(admin).recallBatch(2n, "Expired & recalled");
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(2n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "BatchIsRecalled");

    // Exercise remaining isTransitionAllowed branches explicitly
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Flagged, BatchStatus.QualityApproved),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Rejected, BatchStatus.QualityApproved),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.ReceivedByDistributor, BatchStatus.InTransit),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.ReceivedByWholesaler, BatchStatus.InTransit),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.ReceivedByPharmacy, BatchStatus.Dispensed),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.PartiallyDispensed, BatchStatus.Dispensed),
    ).to.equal(true);
  });

  it("covers BatchManager paused modifiers and recalled dispense/accept guards", async () => {
    const {
      batchManager,
      admin,
      manufacturer,
      distributor,
      wholesaler,
      pharmacy,
      serials,
      tree,
      now,
    } = await loadFixture(baseFixture);

    // Move batch 1 to pharmacy, recall it, verify dispenseUnits reverts BatchIsRecalled
    await batchManager.connect(manufacturer).approveQuality(1n, "");
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await batchManager.connect(distributor).acceptTransfer(1n);
    await batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address);
    await batchManager.connect(wholesaler).acceptTransfer(1n);
    await batchManager.connect(wholesaler).initiateTransfer(1n, pharmacy.address);
    await batchManager.connect(pharmacy).acceptTransfer(1n);
    await batchManager.connect(admin).recallBatch(1n, "Safety recall");

    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[0]], [tree.getProof(serials[0])]),
    ).to.be.revertedWithCustomError(batchManager, "BatchIsRecalled");

    // Pause BatchManager and verify whenNotPaused guards
    await batchManager.connect(admin).pause();
    await expect(
      batchManager.connect(manufacturer).createBatch({
        drugId: 1n,
        mfgDate: BigInt(now - 5),
        expiryDate: BigInt(now + 5000),
        quantity: 2,
        minTemp: 20,
        maxTemp: 80,
        certificateCID: "bafy-p",
        unitsMerkleRoot: tree.root,
      }),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(manufacturer).approveQuality(1n, ""),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(manufacturer).cancelTransfer(1n),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(distributor).acceptTransfer(1n),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(distributor).rejectTransfer(1n, "x"),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(admin).resolveRejected(1n, true, "x"),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(batchManager.connect(admin).flagBatch(1n, "x")).to.be.revertedWithCustomError(
      batchManager,
      "EnforcedPause",
    );
    await expect(
      batchManager.connect(admin).resolveFlag(1n, true, "x"),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[0]], [tree.getProof(serials[0])]),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(
      batchManager.connect(pharmacy).acknowledgeRecall(1n),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await expect(batchManager.connect(admin).markExpired(1n)).to.be.revertedWithCustomError(
      batchManager,
      "EnforcedPause",
    );
    await expect(batchManager.connect(admin).recallBatch(1n, "x")).to.be.revertedWithCustomError(
      batchManager,
      "EnforcedPause",
    );
    await expect(batchManager.connect(manufacturer).unpause()).to.be.revertedWithCustomError(
      batchManager,
      "Unauthorized",
    );
    await batchManager.connect(admin).unpause();
  });

  it("covers BatchManager modifier guards, InvalidStatusTransition, and monitor early-returns", async () => {
    const {
      batchManager,
      coldChainMonitor,
      admin,
      manufacturer,
      distributor,
      wholesaler,
      pharmacy,
      serials,
      tree,
      now,
    } = await loadFixture(baseFixture);

    // batchMustExist guards across functions
    await expect(batchManager.connect(admin).approveQuality(999n, "")).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(999n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFound");
    await expect(batchManager.connect(manufacturer).cancelTransfer(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.connect(distributor).acceptTransfer(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(
      batchManager.connect(distributor).rejectTransfer(999n, "bad"),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFound");
    await expect(
      batchManager.connect(admin).resolveRejected(999n, true, "ok"),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFound");
    await expect(
      batchManager.connect(admin).resolveFlag(999n, true, "ok"),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFound");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(999n, [serials[0]], [tree.getProof(serials[0])]),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFound");
    await expect(batchManager.connect(admin).recallBatch(999n, "bad")).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.connect(pharmacy).acknowledgeRecall(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.connect(admin).markExpired(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.getBatchHistory(999n, 0, 10)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.getBatchOwnerAndPending(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(batchManager.getTempBounds(999n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotFound",
    );
    await expect(
      batchManager.connect(admin).flagBatchFromMonitor(999n, "x"),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFound");

    // Non-admin guards on resolveRejected & resolveFlag
    await expect(
      batchManager.connect(manufacturer).resolveRejected(1n, true, "x"),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");
    await expect(
      batchManager.connect(manufacturer).resolveFlag(1n, true, "x"),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");

    // InvalidStatusTransition inside _transitionStatus (calling approveQuality twice)
    await batchManager.connect(manufacturer).approveQuality(1n, "");
    await expect(batchManager.connect(manufacturer).approveQuality(1n, "")).to.be.revertedWithCustomError(
      batchManager,
      "InvalidStatusTransition",
    );

    // Trigger ColdChainMonitor breach on Rejected, Recalled, Dispensed, and Expired batches (early returns in flagBatchFromMonitor)
    // Batch 1 -> Rejected
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await batchManager.connect(distributor).rejectTransfer(1n, "Damaged seal");
    let ts = await time.latest();
    await expect(
      coldChainMonitor.connect(admin).logTemperature(1n, 250, 0, 0, "Quarantine bay", ts),
    )
      .to.emit(coldChainMonitor, "TemperatureBreach")
      .and.not.to.emit(batchManager, "BatchFlagged");

    // Batch 1 -> Recalled
    await batchManager.connect(admin).recallBatch(1n, "Escalated");
    ts = await time.latest();
    await expect(
      coldChainMonitor.connect(admin).logTemperature(1n, 250, 0, 0, "Recall vault", ts),
    )
      .to.emit(coldChainMonitor, "TemperatureBreach")
      .and.not.to.emit(batchManager, "BatchFlagged");

    // Batch 2 -> fully Dispensed
    const s2 = generateUnitSerials(2, 1);
    const t2 = buildUnitMerkleTree(2, s2);
    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 2000),
      quantity: 1,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-disp-2",
      unitsMerkleRoot: t2.root,
    });
    await batchManager.connect(manufacturer).approveQuality(2n, "");
    await batchManager.connect(manufacturer).initiateTransfer(2n, distributor.address);
    await batchManager.connect(distributor).acceptTransfer(2n);
    await batchManager.connect(distributor).initiateTransfer(2n, wholesaler.address);
    await batchManager.connect(wholesaler).acceptTransfer(2n);
    await batchManager.connect(wholesaler).initiateTransfer(2n, pharmacy.address);
    await batchManager.connect(pharmacy).acceptTransfer(2n);
    await batchManager.connect(pharmacy).dispenseUnits(2n, [s2[0]], [t2.getProof(s2[0])]);
    ts = await time.latest();
    await expect(
      coldChainMonitor.connect(admin).logTemperature(2n, 250, 0, 0, "Post-dispense log", ts),
    )
      .to.emit(coldChainMonitor, "TemperatureBreach")
      .and.not.to.emit(batchManager, "BatchFlagged");

    // Batch 3 -> Expired
    const s3 = generateUnitSerials(3, 1);
    const t3 = buildUnitMerkleTree(3, s3);
    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 100),
      quantity: 1,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-exp-3",
      unitsMerkleRoot: t3.root,
    });
    await time.increase(200);
    await batchManager.connect(admin).markExpired(3n);
    ts = await time.latest();
    await expect(
      coldChainMonitor.connect(admin).logTemperature(3n, 250, 0, 0, "Expired storage", ts),
    )
      .to.emit(coldChainMonitor, "TemperatureBreach")
      .and.not.to.emit(batchManager, "BatchFlagged");

    // flagBatchFromMonitor when BatchManager is paused reverts EnforcedPause
    await batchManager.connect(admin).pause();
    ts = await time.latest();
    await expect(
      coldChainMonitor.connect(admin).logTemperature(3n, 250, 0, 0, "Paused check", ts),
    ).to.be.revertedWithCustomError(batchManager, "EnforcedPause");
    await batchManager.connect(admin).unpause();
  });
});
