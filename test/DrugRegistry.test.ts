import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { deploySystemFixture } from "./helpers";

describe("DrugRegistry", () => {
  const sampleDrug = {
    name: "Paracetamol 500mg",
    genericName: "Acetaminophen",
    dosageForm: "Tablet",
    strength: "500mg",
    storageConditions: "Store below 25C in dry place",
    approvalNo: "NDA-2026-PARA-500",
    atcCode: "N02BE01",
  };

  it("reverts constructor with zero address", async () => {
    const Factory = await ethers.getContractFactory("DrugRegistry");
    await expect(Factory.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      Factory,
      "ZeroAddress",
    );
  });

  it("registers drugs, blocks duplicate approvalNo, and enforces manufacturer role", async () => {
    const { drugRegistry, manufacturer, distributor } = await loadFixture(deploySystemFixture);

    await expect(
      drugRegistry.connect(distributor).registerDrug(sampleDrug),
    ).to.be.revertedWithCustomError(drugRegistry, "Unauthorized");

    await expect(drugRegistry.connect(manufacturer).registerDrug(sampleDrug))
      .to.emit(drugRegistry, "DrugRegistered")
      .withArgs(
        1n,
        manufacturer.address,
        sampleDrug.name,
        sampleDrug.genericName,
        sampleDrug.dosageForm,
        sampleDrug.strength,
        sampleDrug.storageConditions,
        sampleDrug.approvalNo,
        sampleDrug.atcCode,
        (ts: bigint) => ts > 0n,
      );

    expect(await drugRegistry.drugExists(1n)).to.equal(true);
    expect(await drugRegistry.isDrugActive(1n)).to.equal(true);
    expect(await drugRegistry.getDrugCount()).to.equal(1n);
    expect((await drugRegistry.getDrugsByManufacturer(manufacturer.address)).length).to.equal(1);

    const stored = await drugRegistry.getDrug(1n);
    expect(stored.name).to.equal(sampleDrug.name);
    expect(stored.approvalNo).to.equal(sampleDrug.approvalNo);

    // Duplicate approval number reverts
    await expect(
      drugRegistry.connect(manufacturer).registerDrug({ ...sampleDrug, name: "Copy" }),
    ).to.be.revertedWithCustomError(drugRegistry, "DuplicateApprovalNumber");
  });

  it("validates every empty string field", async () => {
    const { drugRegistry, manufacturer } = await loadFixture(deploySystemFixture);

    const fields = [
      "name",
      "genericName",
      "dosageForm",
      "strength",
      "storageConditions",
      "approvalNo",
      "atcCode",
    ] as const;

    for (const field of fields) {
      await expect(
        drugRegistry.connect(manufacturer).registerDrug({ ...sampleDrug, [field]: "" }),
      ).to.be.revertedWithCustomError(drugRegistry, "EmptyString");
    }
  });

  it("allows admin or owning manufacturer to toggle drug active status and handles pagination/pause", async () => {
    const { drugRegistry, admin, manufacturer, distributor } =
      await loadFixture(deploySystemFixture);

    await drugRegistry.connect(manufacturer).registerDrug(sampleDrug);
    await drugRegistry
      .connect(manufacturer)
      .registerDrug({ ...sampleDrug, name: "Amoxicillin 250mg", approvalNo: "NDA-AMOX-250" });

    await expect(drugRegistry.getDrug(999n)).to.be.revertedWithCustomError(
      drugRegistry,
      "DrugNotFound",
    );
    await expect(
      drugRegistry.connect(admin).setDrugActive(999n, false),
    ).to.be.revertedWithCustomError(drugRegistry, "DrugNotFound");
    await expect(
      drugRegistry.connect(distributor).setDrugActive(1n, false),
    ).to.be.revertedWithCustomError(drugRegistry, "Unauthorized");

    await expect(drugRegistry.connect(manufacturer).setDrugActive(1n, false)).to.emit(
      drugRegistry,
      "DrugStatusUpdated",
    );
    expect(await drugRegistry.isDrugActive(1n)).to.equal(false);

    await drugRegistry.connect(admin).setDrugActive(1n, true);
    expect(await drugRegistry.isDrugActive(1n)).to.equal(true);

    // Pagination
    await expect(drugRegistry.getDrugs(0, 0)).to.be.revertedWithCustomError(
      drugRegistry,
      "InvalidPagination",
    );
    expect((await drugRegistry.getDrugs(0, 1)).length).to.equal(1);
    expect((await drugRegistry.getDrugs(1, 5)).length).to.equal(1);
    expect((await drugRegistry.getDrugs(10, 5)).length).to.equal(0);

    // Pause / Unpause
    await expect(drugRegistry.connect(manufacturer).pause()).to.be.revertedWithCustomError(
      drugRegistry,
      "Unauthorized",
    );
    await drugRegistry.connect(admin).pause();
    await expect(
      drugRegistry.connect(manufacturer).registerDrug({ ...sampleDrug, approvalNo: "NDA-3" }),
    ).to.be.revertedWithCustomError(drugRegistry, "EnforcedPause");
    await drugRegistry.connect(admin).unpause();
  });
});
