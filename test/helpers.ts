import { ethers } from "hardhat";
import {
  RoleRegistry,
  DrugRegistry,
  BatchManager,
  ColdChainMonitor,
} from "../shared/typechain-types";

export enum ParticipantRole {
  None = 0,
  Admin = 1,
  Manufacturer = 2,
  Distributor = 3,
  Wholesaler = 4,
  Pharmacy = 5,
}

export enum ParticipantStatus {
  None = 0,
  Pending = 1,
  Approved = 2,
  Rejected = 3,
  Revoked = 4,
}

export enum BatchStatus {
  Manufactured = 0,
  QualityApproved = 1,
  InTransit = 2,
  ReceivedByDistributor = 3,
  ReceivedByWholesaler = 4,
  ReceivedByPharmacy = 5,
  PartiallyDispensed = 6,
  Dispensed = 7,
  Recalled = 8,
  Expired = 9,
  Flagged = 10,
  Rejected = 11,
}

export async function deploySystemFixture() {
  const [
    admin,
    manufacturer,
    distributor,
    wholesaler,
    pharmacy,
    consumer,
    sensor,
    other,
    manufacturer2,
  ] = await ethers.getSigners();

  const RoleRegistryFactory = await ethers.getContractFactory("RoleRegistry");
  const roleRegistry = (await RoleRegistryFactory.deploy(
    admin.address,
    "FDA National Regulator",
    "REG-US-0001",
    "Silver Spring, MD, USA",
  )) as unknown as RoleRegistry;

  const DrugRegistryFactory = await ethers.getContractFactory("DrugRegistry");
  const drugRegistry = (await DrugRegistryFactory.deploy(
    await roleRegistry.getAddress(),
  )) as unknown as DrugRegistry;

  const BatchManagerFactory = await ethers.getContractFactory("BatchManager");
  const batchManager = (await BatchManagerFactory.deploy(
    await roleRegistry.getAddress(),
    await drugRegistry.getAddress(),
  )) as unknown as BatchManager;

  const ColdChainMonitorFactory = await ethers.getContractFactory("ColdChainMonitor");
  const coldChainMonitor = (await ColdChainMonitorFactory.deploy(
    await roleRegistry.getAddress(),
    await batchManager.getAddress(),
  )) as unknown as ColdChainMonitor;

  await batchManager.connect(admin).setColdChainMonitor(await coldChainMonitor.getAddress());

  await roleRegistry
    .connect(admin)
    .registerParticipant(
      manufacturer.address,
      "NovaBio Pharma Labs",
      "MFG-2026-001",
      ParticipantRole.Manufacturer,
      "Boston, MA, USA",
    );
  await roleRegistry
    .connect(admin)
    .registerParticipant(
      distributor.address,
      "ColdStream Logistics",
      "DST-2026-002",
      ParticipantRole.Distributor,
      "Newark, NJ, USA",
    );
  await roleRegistry
    .connect(admin)
    .registerParticipant(
      wholesaler.address,
      "MedLink Wholesale",
      "WHL-2026-003",
      ParticipantRole.Wholesaler,
      "Chicago, IL, USA",
    );
  await roleRegistry
    .connect(admin)
    .registerParticipant(
      pharmacy.address,
      "Metro Care Hospital Pharmacy",
      "PHM-2026-004",
      ParticipantRole.Pharmacy,
      "San Francisco, CA, USA",
    );

  return {
    roleRegistry,
    drugRegistry,
    batchManager,
    coldChainMonitor,
    admin,
    manufacturer,
    distributor,
    wholesaler,
    pharmacy,
    consumer,
    sensor,
    other,
    manufacturer2,
  };
}
