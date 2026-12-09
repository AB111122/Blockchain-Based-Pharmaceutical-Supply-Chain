import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { BatchStatus, deploySystemFixture, ParticipantRole } from "./helpers";
import { buildUnitMerkleTree, generateUnitSerials } from "../shared/merkle";

describe("BatchManager", () => {
  async function deployedWithDrugFixture() {
    const ctx = await deploySystemFixture();
    await ctx.drugRegistry.connect(ctx.manufacturer).registerDrug({
      name: "Insulin glargine 100IU/mL",
      genericName: "Insulin glargine",
      dosageForm: "Solution for injection",
      strength: "100IU/mL",
      storageConditions: "2C to 8C refrigerated",
      approvalNo: "BLA-INS-100",
      atcCode: "A10AE04",
    });
    const now = await time.latest();
    const serials = generateUnitSerials(1, 5);
    const tree = buildUnitMerkleTree(1, serials);
    return { ...ctx, now, serials, tree };
  }

  it("validates constructor and setColdChainMonitor", async () => {
    const { roleRegistry, drugRegistry, batchManager, admin, manufacturer } =
      await loadFixture(deployedWithDrugFixture);
    const Factory = await ethers.getContractFactory("BatchManager");

    await expect(
      Factory.deploy(ethers.ZeroAddress, await drugRegistry.getAddress()),
    ).to.be.revertedWithCustomError(Factory, "ZeroAddress");
    await expect(
      Factory.deploy(await roleRegistry.getAddress(), ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(Factory, "ZeroAddress");

    await expect(
      batchManager.connect(manufacturer).setColdChainMonitor(manufacturer.address),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");
    await expect(
      batchManager.connect(admin).setColdChainMonitor(ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(batchManager, "ZeroAddress");
  });

  it("validates all createBatch error branches and mints ERC-721 tokenId == batchId", async () => {
    const { batchManager, drugRegistry, admin, manufacturer, distributor, now, tree } =
      await loadFixture(deployedWithDrugFixture);

    const validInput = {
      drugId: 1n,
      mfgDate: BigInt(now - 100),
      expiryDate: BigInt(now + 86400 * 30),
      quantity: 5,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
      unitsMerkleRoot: tree.root,
    };

    await expect(
      batchManager.connect(distributor).createBatch(validInput),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");

    await expect(
      batchManager.connect(manufacturer).createBatch({ ...validInput, drugId: 99n }),
    ).to.be.revertedWithCustomError(batchManager, "DrugNotFound");

    await drugRegistry.connect(admin).setDrugActive(1n, false);
    await expect(
      batchManager.connect(manufacturer).createBatch(validInput),
    ).to.be.revertedWithCustomError(batchManager, "DrugInactive");
    await drugRegistry.connect(admin).setDrugActive(1n, true);

    await expect(
      batchManager.connect(manufacturer).createBatch({ ...validInput, mfgDate: BigInt(now + 9999) }),
    ).to.be.revertedWithCustomError(batchManager, "InvalidDates");
    await expect(
      batchManager
        .connect(manufacturer)
        .createBatch({ ...validInput, expiryDate: validInput.mfgDate }),
    ).to.be.revertedWithCustomError(batchManager, "InvalidDates");
    await expect(
      batchManager
        .connect(manufacturer)
        .createBatch({ ...validInput, expiryDate: BigInt(now - 50) }),
    ).to.be.revertedWithCustomError(batchManager, "InvalidDates");

    await expect(
      batchManager.connect(manufacturer).createBatch({ ...validInput, quantity: 0 }),
    ).to.be.revertedWithCustomError(batchManager, "InvalidQuantity");
    await expect(
      batchManager.connect(manufacturer).createBatch({ ...validInput, minTemp: 80, maxTemp: 20 }),
    ).to.be.revertedWithCustomError(batchManager, "InvalidTemperatureRange");
    await expect(
      batchManager.connect(manufacturer).createBatch({ ...validInput, certificateCID: "" }),
    ).to.be.revertedWithCustomError(batchManager, "EmptyString");
    await expect(
      batchManager
        .connect(manufacturer)
        .createBatch({ ...validInput, unitsMerkleRoot: ethers.ZeroHash }),
    ).to.be.revertedWithCustomError(batchManager, "InvalidMerkleRoot");

    await expect(batchManager.connect(manufacturer).createBatch(validInput)).to.emit(
      batchManager,
      "BatchCreated",
    );

    expect(await batchManager.ownerOf(1n)).to.equal(manufacturer.address);
    expect(await batchManager.getBatchCount()).to.equal(1n);

    // Direct ERC-721 transferFrom must revert
    await expect(
      batchManager.connect(manufacturer).transferFrom(manufacturer.address, distributor.address, 1n),
    ).to.be.revertedWithCustomError(batchManager, "DirectTransferNotAllowed");
  });

  it("enforces explicit state transition table, quality approval, custody cancel/reject/resolve", async () => {
    const {
      batchManager,
      roleRegistry,
      admin,
      manufacturer,
      distributor,
      wholesaler,
      pharmacy,
      other,
      now,
      tree,
    } = await loadFixture(deployedWithDrugFixture);

    // Transition table spot checks
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Manufactured, BatchStatus.QualityApproved),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Manufactured, BatchStatus.Dispensed),
    ).to.equal(false);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Recalled, BatchStatus.QualityApproved),
    ).to.equal(false);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Dispensed, BatchStatus.Recalled),
    ).to.equal(true);
    expect(
      await batchManager.isTransitionAllowed(BatchStatus.Expired, BatchStatus.InTransit),
    ).to.equal(false);

    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 86400 * 30),
      quantity: 5,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-cert-v1",
      unitsMerkleRoot: tree.root,
    });

    // Cannot transfer before QualityApproved
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "InvalidStatusTransition");

    // Unauthorized approveQuality
    await expect(
      batchManager.connect(distributor).approveQuality(1n, ""),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");

    // Approve quality with updated CID
    await expect(batchManager.connect(manufacturer).approveQuality(1n, "bafy-cert-v2")).to.emit(
      batchManager,
      "QualityApproved",
    );
    expect((await batchManager.getBatch(1n)).certificateCID).to.equal("bafy-cert-v2");

    // Initiate transfer errors
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(batchManager, "ZeroAddress");
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, manufacturer.address),
    ).to.be.revertedWithCustomError(batchManager, "SelfTransferNotAllowed");
    await expect(
      batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address),
    ).to.be.revertedWithCustomError(batchManager, "NotBatchOwner");
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, other.address),
    ).to.be.revertedWithCustomError(batchManager, "ParticipantNotApproved");
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, wholesaler.address),
    ).to.be.revertedWithCustomError(batchManager, "InvalidNextRole");

    // Valid initiate + cancel
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await expect(batchManager.connect(distributor).cancelTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "NotTransferSender",
    );
    await expect(batchManager.connect(manufacturer).cancelTransfer(1n)).to.emit(
      batchManager,
      "TransferCancelled",
    );
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.QualityApproved);

    // Cancel when no active transfer reverts
    await expect(batchManager.connect(manufacturer).cancelTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "NoActiveTransfer",
    );

    // Initiate + rejectTransfer + resolveRejected (resume)
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await expect(
      batchManager.connect(distributor).rejectTransfer(1n, ""),
    ).to.be.revertedWithCustomError(batchManager, "EmptyString");
    await expect(
      batchManager.connect(wholesaler).rejectTransfer(1n, "Wrong"),
    ).to.be.revertedWithCustomError(batchManager, "NotTransferReceiver");

    await expect(
      batchManager.connect(distributor).rejectTransfer(1n, "Damaged seal"),
    ).to.emit(batchManager, "TransferRejected");
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.Rejected);

    // Resolve rejected errors
    await expect(
      batchManager.connect(admin).resolveRejected(1n, true, ""),
    ).to.be.revertedWithCustomError(batchManager, "EmptyString");
    await expect(
      batchManager.connect(manufacturer).resolveRejected(1n, true, "Fixed"),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");

    await expect(
      batchManager.connect(admin).resolveRejected(1n, true, "Re-sealed after QA"),
    ).to.emit(batchManager, "SideStateResolved");
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.QualityApproved);

    // Calling resolveRejected when not Rejected reverts
    await expect(
      batchManager.connect(admin).resolveRejected(1n, false, "No"),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotRejected");

    // Initiate again and test acceptTransfer errors
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await expect(batchManager.connect(wholesaler).acceptTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "NotTransferReceiver",
    );

    // Revoke distributor before acceptance -> revert ParticipantNotApproved
    await roleRegistry.connect(admin).revokeParticipant(distributor.address, "Audit hold");
    await expect(batchManager.connect(distributor).acceptTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "ParticipantNotApproved",
    );
    await roleRegistry
      .connect(admin)
      .registerParticipant(
        distributor.address,
        "ColdStream Logistics",
        "DST-2026-002",
        ParticipantRole.Distributor,
        "Newark, NJ",
      );

    await batchManager.connect(distributor).acceptTransfer(1n);
    expect(await batchManager.ownerOf(1n)).to.equal(distributor.address);
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.ReceivedByDistributor);

    // Test reject -> escalate to Recalled
    await batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address);
    await batchManager.connect(wholesaler).rejectTransfer(1n, "Contaminated");
    await expect(
      batchManager.connect(admin).resolveRejected(1n, false, "Confirmed contamination"),
    ).to.emit(batchManager, "BatchRecalled");
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.Recalled);

    // Pharmacy cannot accept when no active transfer
    await expect(batchManager.connect(pharmacy).acceptTransfer(1n)).to.be.revertedWithCustomError(
      batchManager,
      "NoActiveTransfer",
    );
  });

  it("handles Flagged state resolution (resume & recall), recall acknowledgements, and expiry", async () => {
    const { batchManager, admin, manufacturer, distributor, other, now, tree } =
      await loadFixture(deployedWithDrugFixture);

    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 1000),
      quantity: 5,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-cert",
      unitsMerkleRoot: tree.root,
    });
    await batchManager.connect(manufacturer).approveQuality(1n, "");

    // Flag manually by admin
    await expect(batchManager.connect(admin).flagBatch(1n, "")).to.be.revertedWithCustomError(
      batchManager,
      "EmptyString",
    );
    await expect(
      batchManager.connect(manufacturer).flagBatchFromMonitor(1n, "Spoof"),
    ).to.be.revertedWithCustomError(batchManager, "NotColdChainMonitor");

    await expect(
      batchManager.connect(admin).flagBatch(1n, "Lab audit check"),
    ).to.emit(batchManager, "BatchFlagged");

    // Transfer blocked while flagged
    await expect(
      batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address),
    ).to.be.revertedWithCustomError(batchManager, "BatchIsFlagged");

    // Resolve flag -> resume
    await expect(
      batchManager.connect(admin).resolveFlag(1n, true, ""),
    ).to.be.revertedWithCustomError(batchManager, "EmptyString");
    await expect(
      batchManager.connect(admin).resolveFlag(1n, true, "Stability verified"),
    ).to.emit(batchManager, "SideStateResolved");
    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.QualityApproved);

    // Resolve flag when not flagged reverts
    await expect(
      batchManager.connect(admin).resolveFlag(1n, false, "Not flagged"),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotFlagged");

    // Flag again and escalate to Recall
    await batchManager.connect(admin).flagBatch(1n, "Severe excursion");
    await expect(
      batchManager.connect(admin).resolveFlag(1n, false, "Potency compromised"),
    ).to.emit(batchManager, "BatchRecalled");

    // Recall errors & acknowledgeRecall
    await expect(
      batchManager.connect(admin).recallBatch(1n, "Again"),
    ).to.be.revertedWithCustomError(batchManager, "BatchIsRecalled");
    await expect(
      batchManager.connect(other).acknowledgeRecall(1n),
    ).to.be.revertedWithCustomError(batchManager, "ParticipantNotApproved");

    await expect(batchManager.connect(manufacturer).acknowledgeRecall(1n)).to.emit(
      batchManager,
      "RecallAcknowledged",
    );
    expect(await batchManager.hasAcknowledgedRecall(1n, manufacturer.address)).to.equal(true);
    expect(await batchManager.getRecallAckCount(1n)).to.equal(1n);

    await expect(
      batchManager.connect(manufacturer).acknowledgeRecall(1n),
    ).to.be.revertedWithCustomError(batchManager, "RecallAlreadyAcknowledged");

    // Create batch 2 to test expiry
    const serials2 = generateUnitSerials(2, 3);
    const tree2 = buildUnitMerkleTree(2, serials2);
    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 200),
      quantity: 3,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-cert-2",
      unitsMerkleRoot: tree2.root,
    });

    await expect(batchManager.connect(other).markExpired(2n)).to.be.revertedWithCustomError(
      batchManager,
      "BatchNotYetExpired",
    );
    await expect(
      batchManager.connect(manufacturer).acknowledgeRecall(2n),
    ).to.be.revertedWithCustomError(batchManager, "BatchNotRecalled");
    await expect(
      batchManager.connect(distributor).recallBatch(2n, "Not authorized"),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");
    await expect(
      batchManager.connect(manufacturer).recallBatch(2n, ""),
    ).to.be.revertedWithCustomError(batchManager, "EmptyString");

    // Advance time past expiry
    await time.increase(500);
    await expect(
      batchManager.connect(manufacturer).approveQuality(2n, ""),
    ).to.be.revertedWithCustomError(batchManager, "BatchAlreadyExpired");

    await expect(batchManager.connect(other).markExpired(2n)).to.emit(batchManager, "BatchExpired");
    const ver = await batchManager.verifyBatch(2n);
    expect(ver.exists).to.equal(true);
    expect(ver.isExpired).to.equal(true);

    // verifyBatch on non-existent ID
    const missing = await batchManager.verifyBatch(9999n);
    expect(missing.exists).to.equal(false);
    expect(missing.authentic).to.equal(false);

    // verifyUnit on non-existent batch
    const [uValid, uDisp] = await batchManager.verifyUnit(9999n, "FAKE", []);
    expect(uValid).to.equal(false);
    expect(uDisp).to.equal(false);

    // Pagination & pause
    await expect(batchManager.getBatchHistory(1n, 0, 0)).to.be.revertedWithCustomError(
      batchManager,
      "InvalidPagination",
    );
    expect((await batchManager.getBatchHistory(1n, 0, 2)).length).to.equal(2);
    expect((await batchManager.getBatchHistory(1n, 99, 5)).length).to.equal(0);

    await batchManager.connect(admin).pause();
    await expect(batchManager.connect(admin).recallBatch(2n, "Paused")).to.be.revertedWithCustomError(
      batchManager,
      "EnforcedPause",
    );
    await batchManager.connect(admin).unpause();
  });

  it("enforces Merkle proof unit verification, prevents double dispense, and transitions to Dispensed", async () => {
    const { batchManager, manufacturer, distributor, wholesaler, pharmacy, now, serials, tree } =
      await loadFixture(deployedWithDrugFixture);

    await batchManager.connect(manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 86400 * 30),
      quantity: 5,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-cert",
      unitsMerkleRoot: tree.root,
    });
    await batchManager.connect(manufacturer).approveQuality(1n, "");
    await batchManager.connect(manufacturer).initiateTransfer(1n, distributor.address);
    await batchManager.connect(distributor).acceptTransfer(1n);
    await batchManager.connect(distributor).initiateTransfer(1n, wholesaler.address);
    await batchManager.connect(wholesaler).acceptTransfer(1n);
    await batchManager.connect(wholesaler).initiateTransfer(1n, pharmacy.address);
    await batchManager.connect(pharmacy).acceptTransfer(1n);

    // Verify unit before dispense
    const proof0 = tree.getProof(serials[0]);
    const [validBefore, dispensedBefore] = await batchManager.verifyUnit(1n, serials[0], proof0);
    expect(validBefore).to.equal(true);
    expect(dispensedBefore).to.equal(false);

    // Error cases on dispenseUnits
    await expect(
      batchManager.connect(wholesaler).dispenseUnits(1n, [serials[0]], [proof0]),
    ).to.be.revertedWithCustomError(batchManager, "NotBatchOwner");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [], []),
    ).to.be.revertedWithCustomError(batchManager, "EmptyDispenseList");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[0]], []),
    ).to.be.revertedWithCustomError(batchManager, "ArrayLengthMismatch");
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, ["FAKE-SERIAL"], [proof0]),
    ).to.be.revertedWithCustomError(batchManager, "InvalidUnitProof");

    // Partial dispense (2 units)
    await expect(
      batchManager
        .connect(pharmacy)
        .dispenseUnits(1n, [serials[0], serials[1]], [tree.getProof(serials[0]), tree.getProof(serials[1])]),
    ).to.emit(batchManager, "UnitsDispensed");

    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.PartiallyDispensed);
    expect((await batchManager.getBatch(1n)).remainingQuantity).to.equal(3n);

    const [validAfter, dispensedAfter] = await batchManager.verifyUnit(1n, serials[0], proof0);
    expect(validAfter).to.equal(true);
    expect(dispensedAfter).to.equal(true);

    // Double dispense same serial must revert!
    await expect(
      batchManager.connect(pharmacy).dispenseUnits(1n, [serials[0]], [proof0]),
    ).to.be.revertedWithCustomError(batchManager, "UnitAlreadyDispensed");

    // Requesting more than remainingQuantity reverts
    await expect(
      batchManager
        .connect(pharmacy)
        .dispenseUnits(
          1n,
          [serials[2], serials[3], serials[4], serials[0]],
          [
            tree.getProof(serials[2]),
            tree.getProof(serials[3]),
            tree.getProof(serials[4]),
            proof0,
          ],
        ),
    ).to.be.revertedWithCustomError(batchManager, "InsufficientRemainingQuantity");

    // Dispense remaining 3 units -> transitions to Dispensed
    await batchManager
      .connect(pharmacy)
      .dispenseUnits(
        1n,
        [serials[2], serials[3], serials[4]],
        [tree.getProof(serials[2]), tree.getProof(serials[3]), tree.getProof(serials[4])],
      );

    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.Dispensed);
    expect((await batchManager.getBatch(1n)).remainingQuantity).to.equal(0n);

    // Manufacturer can still recall post-dispense for patient safety alert
    await expect(
      batchManager.connect(manufacturer).recallBatch(1n, "Post-market safety advisory"),
    ).to.emit(batchManager, "BatchRecalled");
  });

  it("restricts minting to approved manufacturers and reports revoked minter as not authentic in verifyBatch", async () => {
    const { batchManager, roleRegistry, admin, manufacturer, distributor, other, now, tree } =
      await loadFixture(deployedWithDrugFixture);

    const validInput = {
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 86400 * 30),
      quantity: 5,
      minTemp: 20,
      maxTemp: 80,
      certificateCID: "bafy-auth-cert",
      unitsMerkleRoot: tree.root,
    };

    // Unregistered wallet and non-manufacturer roles cannot mint
    await expect(
      batchManager.connect(other).createBatch(validInput),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");
    await expect(
      batchManager.connect(distributor).createBatch(validInput),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");

    // Approved manufacturer mints Batch #1 -> verifyBatch reports exists=true, authentic=true
    await batchManager.connect(manufacturer).createBatch(validInput);
    const beforeRevoke = await batchManager.verifyBatch(1n);
    expect(beforeRevoke.exists).to.equal(true);
    expect(beforeRevoke.authentic).to.equal(true);

    // Revoke manufacturer -> cannot mint new batches AND verifyBatch reports authentic=false
    await roleRegistry
      .connect(admin)
      .revokeParticipant(manufacturer.address, "GMP license suspended");

    await expect(
      batchManager.connect(manufacturer).createBatch(validInput),
    ).to.be.revertedWithCustomError(batchManager, "Unauthorized");

    const afterRevoke = await batchManager.verifyBatch(1n);
    expect(afterRevoke.exists).to.equal(true);
    expect(afterRevoke.authentic).to.equal(false);

    // Re-approving manufacturer restores live authenticity check
    await roleRegistry
      .connect(admin)
      .registerParticipant(
        manufacturer.address,
        "NovaBio Pharma Labs",
        "MFG-2026-001",
        ParticipantRole.Manufacturer,
        "Boston, MA, USA",
      );
    const afterReapprove = await batchManager.verifyBatch(1n);
    expect(afterReapprove.exists).to.equal(true);
    expect(afterReapprove.authentic).to.equal(true);
  });
});
