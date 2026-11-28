import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { deploySystemFixture, ParticipantRole, ParticipantStatus } from "./helpers";

describe("RoleRegistry", () => {
  it("validates constructor arguments", async () => {
    const [admin] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("RoleRegistry");

    await expect(
      Factory.deploy(ethers.ZeroAddress, "Admin", "LIC", "Loc"),
    ).to.be.revertedWithCustomError(Factory, "ZeroAddress");
    await expect(Factory.deploy(admin.address, "", "LIC", "Loc")).to.be.revertedWithCustomError(
      Factory,
      "EmptyString",
    );
    await expect(Factory.deploy(admin.address, "Admin", "", "Loc")).to.be.revertedWithCustomError(
      Factory,
      "EmptyString",
    );
    await expect(Factory.deploy(admin.address, "Admin", "LIC", "")).to.be.revertedWithCustomError(
      Factory,
      "EmptyString",
    );
  });

  it("initializes deployer as approved Admin and supports admin registration", async () => {
    const { roleRegistry, admin, other } = await loadFixture(deploySystemFixture);

    expect(await roleRegistry.isAdmin(admin.address)).to.equal(true);
    expect(await roleRegistry.isApproved(admin.address)).to.equal(true);
    expect(await roleRegistry.getParticipantRole(admin.address)).to.equal(ParticipantRole.Admin);

    // Register another admin
    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(
          other.address,
          "Deputy Regulator",
          "REG-002",
          ParticipantRole.Admin,
          "Washington, DC",
        ),
    ).to.emit(roleRegistry, "ParticipantRegistered");

    expect(await roleRegistry.isAdmin(other.address)).to.equal(true);
    expect(await roleRegistry.getParticipantCount()).to.equal(6n);
  });

  it("reverts invalid registerParticipant calls", async () => {
    const { roleRegistry, admin, manufacturer, other } = await loadFixture(deploySystemFixture);

    await expect(
      roleRegistry
        .connect(manufacturer)
        .registerParticipant(other.address, "X", "L", ParticipantRole.Pharmacy, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "Unauthorized");

    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(ethers.ZeroAddress, "X", "L", ParticipantRole.Pharmacy, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "ZeroAddress");

    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(other.address, "X", "L", ParticipantRole.None, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "InvalidRole");

    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(other.address, "", "L", ParticipantRole.Pharmacy, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "EmptyString");

    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(other.address, "X", "", ParticipantRole.Pharmacy, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "EmptyString");

    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(other.address, "X", "L", ParticipantRole.Pharmacy, ""),
    ).to.be.revertedWithCustomError(roleRegistry, "EmptyString");

    await expect(
      roleRegistry
        .connect(admin)
        .registerParticipant(manufacturer.address, "Dup", "L", ParticipantRole.Manufacturer, "NY"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantAlreadyExists");
  });

  it("supports self-service requestRegistration, approval, rejection, re-request, and revocation", async () => {
    const { roleRegistry, admin, other, consumer } = await loadFixture(deploySystemFixture);

    // Invalid roles on self-service request
    await expect(
      roleRegistry.connect(other).requestRegistration("A", "L", ParticipantRole.None, "Loc"),
    ).to.be.revertedWithCustomError(roleRegistry, "InvalidRole");
    await expect(
      roleRegistry.connect(other).requestRegistration("A", "L", ParticipantRole.Admin, "Loc"),
    ).to.be.revertedWithCustomError(roleRegistry, "InvalidRole");

    // Valid request
    await expect(
      roleRegistry
        .connect(other)
        .requestRegistration("City Clinic", "PHM-999", ParticipantRole.Pharmacy, "Austin, TX"),
    ).to.emit(roleRegistry, "RegistrationRequested");

    expect(await roleRegistry.getParticipantRole(other.address)).to.equal(ParticipantRole.None);
    expect((await roleRegistry.getParticipant(other.address)).status).to.equal(
      ParticipantStatus.Pending,
    );

    // Duplicate while pending reverts
    await expect(
      roleRegistry
        .connect(other)
        .requestRegistration("City Clinic", "PHM-999", ParticipantRole.Pharmacy, "Austin, TX"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantAlreadyExists");

    // Reject requires non-empty reason
    await expect(
      roleRegistry.connect(admin).rejectParticipant(other.address, ""),
    ).to.be.revertedWithCustomError(roleRegistry, "EmptyString");

    // Reject non-existent reverts
    await expect(
      roleRegistry.connect(admin).rejectParticipant(consumer.address, "No docs"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantNotFound");

    await expect(
      roleRegistry.connect(admin).rejectParticipant(other.address, "Expired license"),
    ).to.emit(roleRegistry, "ParticipantRejected");

    // Rejecting non-pending reverts
    await expect(
      roleRegistry.connect(admin).rejectParticipant(other.address, "Again"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantNotPending");

    // Approving rejected (non-pending) reverts
    await expect(
      roleRegistry.connect(admin).approveParticipant(other.address),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantNotPending");

    // Approving non-existent reverts
    await expect(
      roleRegistry.connect(admin).approveParticipant(consumer.address),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantNotFound");

    // Re-request after rejection succeeds and preserves original slot in _participantAddresses
    const countBefore = await roleRegistry.getParticipantCount();
    await roleRegistry
      .connect(other)
      .requestRegistration("City Clinic", "PHM-999-V2", ParticipantRole.Pharmacy, "Austin, TX");
    expect(await roleRegistry.getParticipantCount()).to.equal(countBefore);

    // Approve
    await expect(roleRegistry.connect(admin).approveParticipant(other.address)).to.emit(
      roleRegistry,
      "ParticipantApproved",
    );
    expect(await roleRegistry.isApprovedWithRole(other.address, ParticipantRole.Pharmacy)).to.equal(
      true,
    );

    // Revoke checks
    await expect(
      roleRegistry.connect(admin).revokeParticipant(other.address, ""),
    ).to.be.revertedWithCustomError(roleRegistry, "EmptyString");
    await expect(
      roleRegistry.connect(admin).revokeParticipant(admin.address, "Self"),
    ).to.be.revertedWithCustomError(roleRegistry, "Unauthorized");
    await expect(
      roleRegistry.connect(admin).revokeParticipant(consumer.address, "Missing"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantNotFound");

    await expect(
      roleRegistry.connect(admin).revokeParticipant(other.address, "Compliance violation"),
    ).to.emit(roleRegistry, "ParticipantRevoked");

    expect(await roleRegistry.isApproved(other.address)).to.equal(false);
    expect(await roleRegistry.getParticipantRole(other.address)).to.equal(ParticipantRole.None);

    // Revoking non-approved reverts
    await expect(
      roleRegistry.connect(admin).revokeParticipant(other.address, "Already revoked"),
    ).to.be.revertedWithCustomError(roleRegistry, "ParticipantNotApproved");

    // Re-registering previously revoked address by admin works cleanly
    await roleRegistry
      .connect(admin)
      .registerParticipant(
        other.address,
        "Deputy Admin",
        "REG-555",
        ParticipantRole.Admin,
        "Austin, TX",
      );
    expect(await roleRegistry.isAdmin(other.address)).to.equal(true);
    await roleRegistry.connect(admin).revokeParticipant(other.address, "Rotation");
    expect(await roleRegistry.isAdmin(other.address)).to.equal(false);
  });

  it("supports pagination and pause/unpause", async () => {
    const { roleRegistry, admin, other } = await loadFixture(deploySystemFixture);

    await expect(roleRegistry.getParticipants(0, 0)).to.be.revertedWithCustomError(
      roleRegistry,
      "InvalidPagination",
    );
    expect((await roleRegistry.getParticipants(0, 2)).length).to.equal(2);
    expect((await roleRegistry.getParticipants(3, 10)).length).to.equal(2);
    expect((await roleRegistry.getParticipants(100, 5)).length).to.equal(0);

    await roleRegistry.connect(admin).pause();
    await expect(
      roleRegistry.connect(other).requestRegistration("A", "L", ParticipantRole.Pharmacy, "Loc"),
    ).to.be.revertedWithCustomError(roleRegistry, "EnforcedPause");
    await roleRegistry.connect(admin).unpause();
  });
});
