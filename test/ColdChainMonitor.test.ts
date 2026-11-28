import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { BatchStatus, deploySystemFixture } from "./helpers";
import { buildUnitMerkleTree, generateUnitSerials } from "../shared/merkle";

describe("ColdChainMonitor", () => {
  async function monitorFixture() {
    const ctx = await deploySystemFixture();
    await ctx.drugRegistry.connect(ctx.manufacturer).registerDrug({
      name: "Insulin glargine 100IU/mL",
      genericName: "Insulin glargine",
      dosageForm: "Injectable",
      strength: "100IU/mL",
      storageConditions: "2C-8C",
      approvalNo: "BLA-CC-01",
      atcCode: "A10AE04",
    });

    const now = await time.latest();
    const serials = generateUnitSerials(1, 5);
    const tree = buildUnitMerkleTree(1, serials);

    await ctx.batchManager.connect(ctx.manufacturer).createBatch({
      drugId: 1n,
      mfgDate: BigInt(now - 10),
      expiryDate: BigInt(now + 86400 * 30),
      quantity: 5,
      minTemp: 20, // 2.0 C
      maxTemp: 80, // 8.0 C
      certificateCID: "bafy-cold-cert",
      unitsMerkleRoot: tree.root,
    });
    await ctx.batchManager.connect(ctx.manufacturer).approveQuality(1n, "");
    await ctx.batchManager.connect(ctx.manufacturer).initiateTransfer(1n, ctx.distributor.address);

    return { ...ctx, now };
  }

  it("validates constructor arguments", async () => {
    const { roleRegistry, batchManager } = await loadFixture(monitorFixture);
    const Factory = await ethers.getContractFactory("ColdChainMonitor");

    await expect(
      Factory.deploy(ethers.ZeroAddress, await batchManager.getAddress()),
    ).to.be.revertedWithCustomError(Factory, "ZeroAddress");
    await expect(
      Factory.deploy(await roleRegistry.getAddress(), ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(Factory, "ZeroAddress");
  });

  it("manages sensor registration and revocation with strict access controls", async () => {
    const { coldChainMonitor, admin, distributor, wholesaler, sensor, other } =
      await loadFixture(monitorFixture);

    await expect(
      coldChainMonitor.connect(admin).registerSensor(ethers.ZeroAddress, "IOT-1", distributor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "ZeroAddress");
    await expect(
      coldChainMonitor.connect(admin).registerSensor(sensor.address, "", distributor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "EmptyString");
    await expect(
      coldChainMonitor.connect(admin).registerSensor(sensor.address, "IOT-1", other.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "ParticipantNotApproved");
    await expect(
      coldChainMonitor.connect(wholesaler).registerSensor(sensor.address, "IOT-1", distributor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "Unauthorized");

    // Distributor registers its own sensor
    await expect(
      coldChainMonitor.connect(distributor).registerSensor(sensor.address, "IOT-THERM-01", distributor.address),
    ).to.emit(coldChainMonitor, "SensorRegistered");

    expect(await coldChainMonitor.isActiveSensor(sensor.address)).to.equal(true);
    expect(await coldChainMonitor.getSensorCount()).to.equal(1n);
    expect((await coldChainMonitor.getSensor(sensor.address)).deviceId).to.equal("IOT-THERM-01");

    // Duplicate registration reverts
    await expect(
      coldChainMonitor.connect(admin).registerSensor(sensor.address, "IOT-DUP", distributor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "SensorAlreadyRegistered");

    // Unauthorized revoke reverts
    await expect(
      coldChainMonitor.connect(wholesaler).revokeSensor(sensor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "Unauthorized");

    await expect(coldChainMonitor.connect(distributor).revokeSensor(sensor.address)).to.emit(
      coldChainMonitor,
      "SensorRevoked",
    );
    expect(await coldChainMonitor.isActiveSensor(sensor.address)).to.equal(false);

    await expect(
      coldChainMonitor.connect(admin).revokeSensor(sensor.address),
    ).to.be.revertedWithCustomError(coldChainMonitor, "SensorNotFound");
  });

  it("logs valid temperature checkpoints, rejects drift/unauthorized callers, and auto-flags breaches", async () => {
    const { coldChainMonitor, batchManager, admin, manufacturer, distributor, wholesaler, sensor, other } =
      await loadFixture(monitorFixture);

    await coldChainMonitor
      .connect(admin)
      .registerSensor(sensor.address, "IOT-TRUCK-09", distributor.address);

    const ts = await time.latest();

    // Error cases
    await expect(
      coldChainMonitor.connect(manufacturer).logTemperature(999n, 45, 40712800, -74006000, "NYC", ts),
    ).to.be.revertedWithCustomError(coldChainMonitor, "BatchNotFound");

    await expect(
      coldChainMonitor.connect(manufacturer).logTemperature(1n, 45, 40712800, -74006000, "", ts),
    ).to.be.revertedWithCustomError(coldChainMonitor, "EmptyString");

    // Timestamp too old (>15 min) or too far in future (>5 min)
    await expect(
      coldChainMonitor
        .connect(manufacturer)
        .logTemperature(1n, 45, 40712800, -74006000, "NYC", ts - 1200),
    ).to.be.revertedWithCustomError(coldChainMonitor, "InvalidTimestamp");
    await expect(
      coldChainMonitor
        .connect(manufacturer)
        .logTemperature(1n, 45, 40712800, -74006000, "NYC", ts + 600),
    ).to.be.revertedWithCustomError(coldChainMonitor, "InvalidTimestamp");

    // Unauthorized caller (wholesaler is neither owner nor pending receiver)
    await expect(
      coldChainMonitor
        .connect(wholesaler)
        .logTemperature(1n, 45, 40712800, -74006000, "Chicago", ts),
    ).to.be.revertedWithCustomError(coldChainMonitor, "UnauthorizedTemperatureRecorder");

    // Unregistered address
    await expect(
      coldChainMonitor.connect(other).logTemperature(1n, 45, 40712800, -74006000, "Unknown", ts),
    ).to.be.revertedWithCustomError(coldChainMonitor, "UnauthorizedTemperatureRecorder");

    // Valid reading by pending receiver's registered IoT sensor (4.5 C)
    await expect(
      coldChainMonitor
        .connect(sensor)
        .logTemperature(1n, 45, 40735700, -74172400, "I-95 Reefer Hub, Newark NJ", ts),
    ).to.emit(coldChainMonitor, "TemperatureLogged");

    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.InTransit);

    // Valid reading by Admin
    await coldChainMonitor
      .connect(admin)
      .logTemperature(1n, 50, 40735700, -74172400, "Regulator Spot Check", ts);

    // Breach reading (14.2 C > 8.0 C maxTemp) -> emits TemperatureBreach AND auto-flags BatchManager!
    await expect(
      coldChainMonitor
        .connect(distributor)
        .logTemperature(1n, 142, 40735700, -74172400, "Reefer Compressor Failure", ts),
    )
      .to.emit(coldChainMonitor, "TemperatureBreach")
      .and.to.emit(batchManager, "BatchFlagged");

    expect((await batchManager.getBatch(1n)).status).to.equal(BatchStatus.Flagged);

    // Second breach reading while already Flagged does not revert (monitor safely ignores re-flagging)
    await expect(
      coldChainMonitor
        .connect(sensor)
        .logTemperature(1n, 150, 40735700, -74172400, "Still Warm", ts),
    ).to.emit(coldChainMonitor, "TemperatureBreach");

    // Pagination & pause
    expect(await coldChainMonitor.getTemperatureLogCount(1n)).to.equal(4n);
    await expect(coldChainMonitor.getTemperatureLogs(1n, 0, 0)).to.be.revertedWithCustomError(
      coldChainMonitor,
      "InvalidPagination",
    );
    expect((await coldChainMonitor.getTemperatureLogs(1n, 0, 2)).length).to.equal(2);
    expect((await coldChainMonitor.getTemperatureLogs(1n, 2, 10)).length).to.equal(2);
    expect((await coldChainMonitor.getTemperatureLogs(1n, 50, 5)).length).to.equal(0);

    await coldChainMonitor.connect(admin).pause();
    await expect(
      coldChainMonitor.connect(distributor).logTemperature(1n, 45, 0, 0, "Paused", ts),
    ).to.be.revertedWithCustomError(coldChainMonitor, "EnforcedPause");
    await coldChainMonitor.connect(admin).unpause();
  });
});
