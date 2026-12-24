import { ethers } from "ethers";
import {
  RoleRegistry__factory,
  DrugRegistry__factory,
  BatchManager__factory,
  ColdChainMonitor__factory,
} from "@shared/typechain-types";
import generatedDeployments from "@/generated/deployments.json";
import { api } from "./api";

export const EXPECTED_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || 31337);
export const RPC_URL = import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545";

export const ROLE_ENUM = {
  None: 0,
  Admin: 1,
  Manufacturer: 2,
  Distributor: 3,
  Wholesaler: 4,
  Pharmacy: 5,
} as const;

export const ROLE_NAMES = [
  "None",
  "Admin",
  "Manufacturer",
  "Distributor",
  "Wholesaler",
  "Pharmacy",
] as const;

export const PARTICIPANT_STATUS_NAMES = [
  "None",
  "Pending",
  "Approved",
  "Rejected",
  "Revoked",
] as const;

export const BATCH_STATUS_NAMES = [
  "Manufactured",
  "QualityApproved",
  "InTransit",
  "ReceivedByDistributor",
  "ReceivedByWholesaler",
  "ReceivedByPharmacy",
  "PartiallyDispensed",
  "Dispensed",
  "Recalled",
  "Expired",
  "Flagged",
  "Rejected",
] as const;

export interface ContractAddresses {
  RoleRegistry: string;
  DrugRegistry: string;
  BatchManager: string;
  ColdChainMonitor: string;
}

let cachedAddresses: ContractAddresses | null = null;
let readProviderInstance: ethers.JsonRpcProvider | null = null;

export function getReadProvider(): ethers.JsonRpcProvider {
  if (!readProviderInstance) {
    readProviderInstance = new ethers.JsonRpcProvider(RPC_URL);
  }
  return readProviderInstance;
}

export async function getContractAddresses(): Promise<ContractAddresses> {
  if (cachedAddresses) return cachedAddresses;
  try {
    const cfg = await api.getDemoConfig();
    if (cfg?.contracts?.RoleRegistry) {
      cachedAddresses = cfg.contracts as ContractAddresses;
      return cachedAddresses;
    }
  } catch {
    // Fall back to statically generated deployment manifest if backend API is unavailable
  }
  const gen = (generatedDeployments as any)?.contracts;
  if (gen?.RoleRegistry?.address) {
    cachedAddresses = {
      RoleRegistry: gen.RoleRegistry.address,
      DrugRegistry: gen.DrugRegistry.address,
      BatchManager: gen.BatchManager.address,
      ColdChainMonitor: gen.ColdChainMonitor.address,
    };
    return cachedAddresses;
  }
  throw new Error("Smart contract addresses are unavailable.");
}

export function clearContractAddressCache() {
  cachedAddresses = null;
}

export async function getReadContracts(customProvider?: ethers.Provider) {
  const addresses = await getContractAddresses();
  const provider = customProvider || getReadProvider();
  return {
    addresses,
    provider,
    roleRegistry: RoleRegistry__factory.connect(addresses.RoleRegistry, provider),
    drugRegistry: DrugRegistry__factory.connect(addresses.DrugRegistry, provider),
    batchManager: BatchManager__factory.connect(addresses.BatchManager, provider),
    coldChainMonitor: ColdChainMonitor__factory.connect(addresses.ColdChainMonitor, provider),
  };
}

export async function getWriteContracts(signer: ethers.Signer) {
  const addresses = await getContractAddresses();
  return {
    addresses,
    roleRegistry: RoleRegistry__factory.connect(addresses.RoleRegistry, signer),
    drugRegistry: DrugRegistry__factory.connect(addresses.DrugRegistry, signer),
    batchManager: BatchManager__factory.connect(addresses.BatchManager, signer),
    coldChainMonitor: ColdChainMonitor__factory.connect(addresses.ColdChainMonitor, signer),
  };
}

/**
 * Direct read-only on-chain verification for public consumers (no wallet needed).
 */
export async function verifyBatchOnChain(batchId: number) {
  const { batchManager, drugRegistry, roleRegistry, coldChainMonitor } = await getReadContracts();
  const ver = await batchManager.verifyBatch(BigInt(batchId));

  if (!ver.exists) {
    return {
      exists: false,
      authentic: false,
      owner: ethers.ZeroAddress,
      status: "Unknown",
      isExpired: false,
      isRecalled: false,
      expiryDate: 0,
      historyLength: 0,
      batch: null,
      drug: null,
      manufacturer: null,
      ownerInfo: null,
      history: [],
      tempLogs: [],
    };
  }

  const batch = await batchManager.getBatch(BigInt(batchId));
  const [drug, manufacturer, ownerInfo, history, tempLogs] = await Promise.all([
    drugRegistry.getDrug(batch.drugId),
    roleRegistry.getParticipant(batch.manufacturer),
    roleRegistry.getParticipant(batch.currentOwner),
    batchManager.getBatchHistory(BigInt(batchId), 0n, 100n),
    coldChainMonitor.getTemperatureLogs(BigInt(batchId), 0n, 100n),
  ]);

  return {
    exists: ver.exists,
    authentic: ver.authentic,
    owner: ver.owner,
    status: BATCH_STATUS_NAMES[Number(ver.status)] || "Manufactured",
    isExpired: ver.isExpired,
    isRecalled: ver.isRecalled,
    expiryDate: Number(ver.expiryDate),
    historyLength: Number(ver.historyLength),
    batch: {
      batchId: Number(batch.batchId),
      drugId: Number(batch.drugId),
      manufacturer: batch.manufacturer,
      currentOwner: batch.currentOwner,
      mfgDate: Number(batch.mfgDate),
      expiryDate: Number(batch.expiryDate),
      quantity: Number(batch.quantity),
      remainingQuantity: Number(batch.remainingQuantity),
      minTemp: Number(batch.minTemp),
      maxTemp: Number(batch.maxTemp),
      status: BATCH_STATUS_NAMES[Number(batch.status)] || "Manufactured",
      certificateCID: batch.certificateCID,
      unitsMerkleRoot: batch.unitsMerkleRoot,
      recallReason: batch.recallReason,
    },
    drug: {
      drugId: Number(drug.drugId),
      name: drug.name,
      genericName: drug.genericName,
      dosageForm: drug.dosageForm,
      strength: drug.strength,
      storageConditions: drug.storageConditions,
      approvalNo: drug.approvalNo,
      atcCode: drug.atcCode,
    },
    manufacturer: {
      wallet: manufacturer.wallet,
      name: manufacturer.name,
      licenseNo: manufacturer.licenseNo,
      location: manufacturer.location,
      role: ROLE_NAMES[Number(manufacturer.role)] || "Manufacturer",
    },
    ownerInfo: {
      wallet: ownerInfo.wallet,
      name: ownerInfo.name,
      licenseNo: ownerInfo.licenseNo,
      location: ownerInfo.location,
      role: ROLE_NAMES[Number(ownerInfo.role)] || "None",
    },
    history: history.map((h) => ({
      actor: h.actor,
      status: BATCH_STATUS_NAMES[Number(h.status)] || "Manufactured",
      timestamp: Number(h.timestamp),
    })),
    tempLogs: tempLogs.map((t) => ({
      recorder: t.recorder,
      tempScaled: Number(t.tempScaled),
      latScaled: Number(t.latScaled),
      lngScaled: Number(t.lngScaled),
      timestamp: Number(t.timestamp),
      breach: t.breach,
      locationLabel: t.locationLabel,
    })),
  };
}
