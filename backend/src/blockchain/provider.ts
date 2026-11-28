import { ethers } from "ethers";
import { config, loadDeployments } from "../config";
import {
  RoleRegistry__factory,
  DrugRegistry__factory,
  BatchManager__factory,
  ColdChainMonitor__factory,
} from "../../../shared/typechain-types";

export const ROLE_LABELS = [
  "None",
  "Admin",
  "Manufacturer",
  "Distributor",
  "Wholesaler",
  "Pharmacy",
] as const;

export const PARTICIPANT_STATUS_LABELS = [
  "None",
  "Pending",
  "Approved",
  "Rejected",
  "Revoked",
] as const;

export const BATCH_STATUS_LABELS = [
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

export function roleToLabel(role: number | bigint): string {
  return ROLE_LABELS[Number(role)] || "None";
}

export function participantStatusToLabel(status: number | bigint): string {
  return PARTICIPANT_STATUS_LABELS[Number(status)] || "None";
}

export function batchStatusToLabel(status: number | bigint): string {
  return BATCH_STATUS_LABELS[Number(status)] || "Manufactured";
}

let cachedProvider: ethers.JsonRpcProvider | null = null;

export function getProvider(): ethers.JsonRpcProvider {
  if (!cachedProvider) {
    cachedProvider = new ethers.JsonRpcProvider(config.rpcUrl);
  }
  return cachedProvider;
}

export function getReadOnlyContracts() {
  const deployments = loadDeployments();
  if (!deployments) {
    throw new Error("Deployments file not found. Deploy contracts first.");
  }
  const provider = getProvider();
  return {
    deployments,
    provider,
    roleRegistry: RoleRegistry__factory.connect(
      deployments.contracts.RoleRegistry.address,
      provider,
    ),
    drugRegistry: DrugRegistry__factory.connect(
      deployments.contracts.DrugRegistry.address,
      provider,
    ),
    batchManager: BatchManager__factory.connect(
      deployments.contracts.BatchManager.address,
      provider,
    ),
    coldChainMonitor: ColdChainMonitor__factory.connect(
      deployments.contracts.ColdChainMonitor.address,
      provider,
    ),
  };
}
