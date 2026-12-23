import { ethers } from "ethers";
import { prisma } from "../db";
import { loadDeployments } from "../config";
import {
  batchStatusToLabel,
  getReadOnlyContracts,
  roleToLabel,
} from "./provider";
import { wsHub } from "../services/websocket";

/**
 * Restart-safe, reorg-aware blockchain event indexer.
 * Persists lastProcessedBlock & lastBlockHash in PostgreSQL (IndexerState).
 * On chain reset / redeploy / block-hash reorg mismatch, safely resets derived tables and replays from block 0.
 * The blockchain remains the canonical source of truth.
 */
export class ChainEventIndexer {
  private pollTimer: NodeJS.Timeout | null = null;
  private syncPromise: Promise<void> | null = null;
  private activeDeploymentAddr = "";

  async start() {
    await this.syncOnce();
    this.pollTimer = setInterval(() => {
      void this.syncOnce();
    }, 1500);
    console.log("⛓️  Blockchain event indexer started (1.5s polling + restart-safe cursor)");
  }

  stop() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async syncOnce(): Promise<void> {
    if (this.syncPromise) {
      await this.syncPromise;
    }
    this.syncPromise = this._doSync().finally(() => {
      this.syncPromise = null;
    });
    return this.syncPromise;
  }

  private async _doSync(): Promise<void> {
    try {
      const deployments = loadDeployments();
      if (!deployments) {
        return;
      }

      const {
        provider,
        roleRegistry,
        drugRegistry,
        batchManager,
        coldChainMonitor,
      } = getReadOnlyContracts();

      const latestBlockNum = await provider.getBlockNumber();
      const latestBlock = await provider.getBlock(latestBlockNum);
      if (!latestBlock) return;

      const batchAddr = deployments.contracts.BatchManager.address.toLowerCase();
      const initialCursor = Math.max(-1, (deployments.deployBlock || 0) - 1);
      let state = await prisma.indexerState.findUnique({ where: { id: "main" } });

      let needsReset = false;
      if (!state) {
        state = await prisma.indexerState.create({
          data: {
            id: "main",
            chainId: deployments.chainId,
            lastProcessedBlock: initialCursor,
            deploymentAddress: batchAddr,
          },
        });
      } else {
        // Detect contract redeployment or local Hardhat node restart
        if (
          state.deploymentAddress !== batchAddr ||
          state.chainId !== deployments.chainId ||
          latestBlockNum < state.lastProcessedBlock
        ) {
          needsReset = true;
        } else if (state.lastProcessedBlock >= 0 && state.lastBlockHash) {
          // Reorg detection on testnets/L1: verify stored block hash still matches canonical chain
          const storedBlock = await provider.getBlock(state.lastProcessedBlock);
          if (!storedBlock || storedBlock.hash !== state.lastBlockHash) {
            console.warn(
              `⚠️  Reorg detected at block ${state.lastProcessedBlock}. Re-syncing from canonical chain.`,
            );
            needsReset = true;
          }
        }
      }

      if (needsReset) {
        console.log("🔄 Detected fresh chain deployment or reorg — resetting mirror tables...");
        await this.resetMirrorTables(deployments.chainId, batchAddr, initialCursor);
        state = await prisma.indexerState.findUniqueOrThrow({ where: { id: "main" } });
      }

      this.activeDeploymentAddr = batchAddr;

      const fromBlock = state.lastProcessedBlock + 1;
      if (fromBlock > latestBlockNum) {
        return;
      }

      const CHUNK_SIZE = 2000;
      for (let start = fromBlock; start <= latestBlockNum; start += CHUNK_SIZE) {
        const end = Math.min(start + CHUNK_SIZE - 1, latestBlockNum);
        await this.processBlockRange(
          start,
          end,
          provider,
          deployments.seededBatches || {},
          {
            roleRegistry,
            drugRegistry,
            batchManager,
            coldChainMonitor,
          },
        );

        const endBlock = await provider.getBlock(end);
        await prisma.indexerState.update({
          where: { id: "main" },
          data: {
            lastProcessedBlock: end,
            lastBlockHash: endBlock?.hash || null,
            deploymentAddress: batchAddr,
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("ECONNREFUSED") && !msg.includes("Deployments file")) {
        console.error("[Indexer] sync error:", msg);
      }
    }
  }

  private async resetMirrorTables(
    chainId: number,
    deploymentAddress: string,
    initialCursor = -1,
  ) {
    await prisma.$transaction([
      prisma.recallAck.deleteMany(),
      prisma.tempLog.deleteMany(),
      prisma.batchEvent.deleteMany(),
      prisma.scanEvent.deleteMany(),
      prisma.batch.deleteMany(),
      prisma.drug.deleteMany(),
      prisma.participant.deleteMany(),
      prisma.auditLog.deleteMany(),
      prisma.notification.deleteMany(),
      prisma.indexerState.upsert({
        where: { id: "main" },
        create: {
          id: "main",
          chainId,
          lastProcessedBlock: initialCursor,
          lastBlockHash: null,
          deploymentAddress,
        },
        update: {
          chainId,
          lastProcessedBlock: initialCursor,
          lastBlockHash: null,
          deploymentAddress,
        },
      }),
    ]);
  }

  private async processBlockRange(
    fromBlock: number,
    toBlock: number,
    provider: ethers.JsonRpcProvider,
    seededBatches: Record<string, { serials: string[]; merkleRoot: string }>,
    contracts: {
      roleRegistry: ethers.BaseContract;
      drugRegistry: ethers.BaseContract;
      batchManager: ethers.BaseContract;
      coldChainMonitor: ethers.BaseContract;
    },
  ) {
    type ContractName = "RoleRegistry" | "DrugRegistry" | "BatchManager" | "ColdChainMonitor";
    type ParsedItem = {
      contractName: ContractName;
      eventName: string;
      args: ethers.Result;
      txHash: string;
      blockNumber: number;
      logIndex: number;
    };

    const entries: Array<{ name: ContractName; contract: ethers.BaseContract }> = [
      { name: "RoleRegistry", contract: contracts.roleRegistry },
      { name: "DrugRegistry", contract: contracts.drugRegistry },
      { name: "BatchManager", contract: contracts.batchManager },
      { name: "ColdChainMonitor", contract: contracts.coldChainMonitor },
    ];

    const allLogs: ParsedItem[] = [];
    for (const { name, contract } of entries) {
      const address = await contract.getAddress();
      const rawLogs = await provider.getLogs({ address, fromBlock, toBlock });
      for (const raw of rawLogs) {
        try {
          const parsed = contract.interface.parseLog({
            topics: [...raw.topics],
            data: raw.data,
          });
          if (parsed) {
            allLogs.push({
              contractName: name,
              eventName: parsed.name,
              args: parsed.args,
              txHash: raw.transactionHash,
              blockNumber: raw.blockNumber,
              logIndex: raw.index,
            });
          }
        } catch {
          // Ignore unrecognized logs
        }
      }
    }

    allLogs.sort((a, b) => {
      if (a.blockNumber !== b.blockNumber) {
        return a.blockNumber - b.blockNumber;
      }
      return a.logIndex - b.logIndex;
    });

    for (const item of allLogs) {
      await this.handleEvent(item, seededBatches);
    }
  }

  private async handleEvent(
    item: {
      contractName: "RoleRegistry" | "DrugRegistry" | "BatchManager" | "ColdChainMonitor";
      eventName: string;
      args: ethers.Result;
      txHash: string;
      blockNumber: number;
      logIndex: number;
    },
    seededBatches: Record<string, { serials: string[]; merkleRoot: string }>,
  ) {
    const { contractName, eventName, args, txHash, blockNumber, logIndex } = item;

    const toDate = (ts: unknown) => {
      const n = Number(ts || 0);
      return n > 0 ? new Date(n * 1000) : new Date();
    };

    const serializeArgs = () =>
      JSON.stringify(args.toObject ? args.toObject() : {}, (_, v) =>
        typeof v === "bigint" ? v.toString() : v,
      );

    let summary = `${contractName}.${eventName}`;
    let actor: string | null = null;
    let entityId: string | null = null;
    let eventTimestamp = new Date();

    if (contractName === "RoleRegistry") {
      if (eventName === "ParticipantRegistered") {
        const wallet = String(args.wallet).toLowerCase();
        const role = roleToLabel(args.role);
        eventTimestamp = toDate(args.timestamp);
        actor = wallet;
        entityId = wallet;
        summary = `Registered ${args.name} (${role})`;
        await prisma.participant.upsert({
          where: { wallet },
          create: {
            wallet,
            name: String(args.name),
            licenseNo: String(args.licenseNo),
            role,
            location: String(args.location),
            status: "Approved",
            registeredAt: eventTimestamp,
            updatedAt: eventTimestamp,
            txHash,
          },
          update: {
            name: String(args.name),
            licenseNo: String(args.licenseNo),
            role,
            location: String(args.location),
            status: "Approved",
            reason: null,
            updatedAt: eventTimestamp,
            txHash,
          },
        });
      } else if (eventName === "RegistrationRequested") {
        const wallet = String(args.wallet).toLowerCase();
        const role = roleToLabel(args.role);
        eventTimestamp = toDate(args.timestamp);
        actor = wallet;
        entityId = wallet;
        summary = `Registration requested by ${args.name} (${role})`;
        await prisma.participant.upsert({
          where: { wallet },
          create: {
            wallet,
            name: String(args.name),
            licenseNo: String(args.licenseNo),
            role,
            location: String(args.location),
            status: "Pending",
            registeredAt: eventTimestamp,
            updatedAt: eventTimestamp,
            txHash,
          },
          update: {
            name: String(args.name),
            licenseNo: String(args.licenseNo),
            role,
            location: String(args.location),
            status: "Pending",
            reason: null,
            updatedAt: eventTimestamp,
            txHash,
          },
        });
        await this.createNotification({
          targetRole: "Admin",
          severity: "info",
          title: "New Participant Registration Request",
          message: `${args.name} requested ${role} access (${args.licenseNo}).`,
          txHash,
        });
      } else if (eventName === "ParticipantApproved") {
        const wallet = String(args.wallet).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = String(args.approvedBy).toLowerCase();
        entityId = wallet;
        summary = `Approved participant ${wallet.slice(0, 10)}…`;
        await prisma.participant.updateMany({
          where: { wallet },
          data: { status: "Approved", reason: null, updatedAt: eventTimestamp, txHash },
        });
      } else if (eventName === "ParticipantRejected") {
        const wallet = String(args.wallet).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = String(args.rejectedBy).toLowerCase();
        entityId = wallet;
        summary = `Rejected participant ${wallet.slice(0, 10)}…: ${args.reason}`;
        await prisma.participant.updateMany({
          where: { wallet },
          data: {
            status: "Rejected",
            reason: String(args.reason),
            updatedAt: eventTimestamp,
            txHash,
          },
        });
      } else if (eventName === "ParticipantRevoked") {
        const wallet = String(args.wallet).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = String(args.revokedBy).toLowerCase();
        entityId = wallet;
        summary = `Revoked participant ${wallet.slice(0, 10)}…: ${args.reason}`;
        await prisma.participant.updateMany({
          where: { wallet },
          data: {
            status: "Revoked",
            reason: String(args.reason),
            updatedAt: eventTimestamp,
            txHash,
          },
        });
        await this.createNotification({
          targetRole: "Admin",
          severity: "warning",
          title: "Participant Access Revoked",
          message: `Wallet ${wallet.slice(0, 10)}… revoked: ${args.reason}`,
          txHash,
        });
      }
    } else if (contractName === "DrugRegistry") {
      if (eventName === "DrugRegistered") {
        const drugId = Number(args.drugId);
        const manufacturer = String(args.manufacturer).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = manufacturer;
        entityId = String(drugId);
        summary = `Registered drug #${drugId}: ${args.name} (${args.approvalNo})`;
        await prisma.drug.upsert({
          where: { drugId },
          create: {
            drugId,
            manufacturer,
            name: String(args.name),
            genericName: String(args.genericName),
            dosageForm: String(args.dosageForm),
            strength: String(args.strength),
            storageConditions: String(args.storageConditions),
            approvalNo: String(args.approvalNo),
            atcCode: String(args.atcCode),
            active: true,
            registeredAt: eventTimestamp,
            txHash,
          },
          update: { active: true },
        });
      } else if (eventName === "DrugStatusUpdated") {
        const drugId = Number(args.drugId);
        eventTimestamp = toDate(args.timestamp);
        actor = String(args.updatedBy).toLowerCase();
        entityId = String(drugId);
        summary = `Drug #${drugId} marked ${args.active ? "Active" : "Inactive"}`;
        await prisma.drug.updateMany({
          where: { drugId },
          data: { active: Boolean(args.active) },
        });
      }
    } else if (contractName === "BatchManager") {
      if (eventName === "BatchCreated") {
        const batchId = Number(args.batchId);
        const drugId = Number(args.drugId);
        const manufacturer = String(args.manufacturer).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = manufacturer;
        entityId = String(batchId);
        summary = `Minted Batch #${batchId} (${args.quantity} units)`;
        const seeded = seededBatches[String(batchId)];

        await prisma.batch.upsert({
          where: { batchId },
          create: {
            batchId,
            drugId,
            manufacturer,
            currentOwner: manufacturer,
            mfgDate: toDate(args.mfgDate),
            expiryDate: toDate(args.expiryDate),
            quantity: Number(args.quantity),
            remainingQuantity: Number(args.quantity),
            minTemp: Number(args.minTemp),
            maxTemp: Number(args.maxTemp),
            status: "Manufactured",
            certificateCID: String(args.certificateCID),
            unitsMerkleRoot: String(args.unitsMerkleRoot),
            createdAt: eventTimestamp,
            txHash,
            unitSerialsJson: seeded ? JSON.stringify(seeded.serials) : null,
          },
          update: {},
        });

        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: manufacturer,
          status: "Manufactured",
          details: `Batch minted with ${args.quantity} serialized units`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "QualityApproved") {
        const batchId = Number(args.batchId);
        eventTimestamp = toDate(args.timestamp);
        actor = String(args.approvedBy).toLowerCase();
        entityId = String(batchId);
        summary = `Batch #${batchId} passed QA inspection`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { status: "QualityApproved", certificateCID: String(args.certificateCID) },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor,
          status: "QualityApproved",
          details: `CoA CID: ${args.certificateCID}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "TransferInitiated") {
        const batchId = Number(args.batchId);
        const from = String(args.from).toLowerCase();
        const to = String(args.to).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = from;
        entityId = String(batchId);
        summary = `Batch #${batchId} shipment initiated -> ${to.slice(0, 10)}…`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { status: "InTransit", pendingFrom: from, pendingTo: to },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: from,
          fromAddress: from,
          toAddress: to,
          status: "InTransit",
          details: `Custody transfer initiated to ${to}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
        await this.createNotification({
          targetWallet: to,
          severity: "info",
          title: `Incoming Shipment — Batch #${batchId}`,
          message: `A pharmaceutical shipment is in transit to your facility. Inspect and accept custody on arrival.`,
          batchId,
          txHash,
        });
      } else if (eventName === "TransferAccepted") {
        const batchId = Number(args.batchId);
        const from = String(args.from).toLowerCase();
        const to = String(args.to).toLowerCase();
        const status = batchStatusToLabel(args.newStatus);
        eventTimestamp = toDate(args.timestamp);
        actor = to;
        entityId = String(batchId);
        summary = `Batch #${batchId} custody accepted (${status})`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { currentOwner: to, status, pendingFrom: null, pendingTo: null },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: to,
          fromAddress: from,
          toAddress: to,
          status,
          details: `Custody accepted on-chain (${status})`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "TransferRejected") {
        const batchId = Number(args.batchId);
        const from = String(args.from).toLowerCase();
        const rejectedBy = String(args.rejectedBy).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = rejectedBy;
        entityId = String(batchId);
        summary = `Batch #${batchId} shipment rejected: ${args.reason}`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: {
            status: "Rejected",
            pendingFrom: null,
            pendingTo: null,
            flagReason: String(args.reason),
          },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: rejectedBy,
          fromAddress: from,
          toAddress: rejectedBy,
          status: "Rejected",
          details: `Rejected: ${args.reason}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
        await this.createNotification({
          targetRole: "Admin",
          severity: "warning",
          title: `Shipment Rejected — Batch #${batchId}`,
          message: `Receiver rejected delivery: ${args.reason}`,
          batchId,
          txHash,
        });
      } else if (eventName === "TransferCancelled") {
        const batchId = Number(args.batchId);
        const cancelledBy = String(args.cancelledBy).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = cancelledBy;
        entityId = String(batchId);
        summary = `Batch #${batchId} transfer cancelled by sender`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { pendingFrom: null, pendingTo: null },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: cancelledBy,
          details: "Sender cancelled pending transfer",
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "BatchStatusChanged") {
        const batchId = Number(args.batchId);
        const newStatus = batchStatusToLabel(args.newStatus);
        eventTimestamp = toDate(args.timestamp);
        actor = String(args.actor).toLowerCase();
        entityId = String(batchId);
        summary = `Batch #${batchId} transitioned to ${newStatus}`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { status: newStatus },
        });
      } else if (eventName === "UnitsDispensed") {
        const batchId = Number(args.batchId);
        const pharmacy = String(args.pharmacy).toLowerCase();
        const remaining = Number(args.remainingQuantity);
        const count = Number(args.count);
        eventTimestamp = toDate(args.timestamp);
        actor = pharmacy;
        entityId = String(batchId);
        const status = remaining === 0 ? "Dispensed" : "PartiallyDispensed";
        summary = `Batch #${batchId}: dispensed ${count} unit(s), ${remaining} remaining`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { remainingQuantity: remaining, status },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: pharmacy,
          status,
          details: `Dispensed ${count} Merkle-verified unit(s). Remaining: ${remaining}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "BatchRecalled") {
        const batchId = Number(args.batchId);
        const recalledBy = String(args.recalledBy).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = recalledBy;
        entityId = String(batchId);
        summary = `RECALL issued for Batch #${batchId}: ${args.reason}`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: {
            status: "Recalled",
            recallReason: String(args.reason),
            pendingFrom: null,
            pendingTo: null,
          },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: recalledBy,
          status: "Recalled",
          details: `RECALL: ${args.reason}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
        await this.createNotification({
          severity: "danger",
          title: `URGENT RECALL — Batch #${batchId}`,
          message: `${args.reason}. Quarantine all remaining units and acknowledge on-chain.`,
          batchId,
          txHash,
        });
      } else if (eventName === "RecallAcknowledged") {
        const batchId = Number(args.batchId);
        const holder = String(args.holder).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = holder;
        entityId = String(batchId);
        summary = `Recall acknowledged for Batch #${batchId} by ${holder.slice(0, 10)}…`;
        await prisma.recallAck.upsert({
          where: { batchId_holder: { batchId, holder } },
          create: { batchId, holder, timestamp: eventTimestamp, txHash, blockNumber },
          update: {},
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: holder,
          status: "Recalled",
          details: `Recall compliance acknowledged by ${holder}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "BatchExpired") {
        const batchId = Number(args.batchId);
        const markedBy = String(args.markedBy).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = markedBy;
        entityId = String(batchId);
        summary = `Batch #${batchId} marked Expired on-chain`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { status: "Expired", pendingFrom: null, pendingTo: null },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: markedBy,
          status: "Expired",
          details: "Batch passed expiry date and locked on-chain",
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "BatchFlagged") {
        const batchId = Number(args.batchId);
        const flaggedBy = String(args.flaggedBy).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = flaggedBy;
        entityId = String(batchId);
        summary = `Batch #${batchId} FLAGGED: ${args.reason}`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { status: "Flagged", flagReason: String(args.reason) },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: flaggedBy,
          status: "Flagged",
          details: `Flagged: ${args.reason}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      } else if (eventName === "SideStateResolved") {
        const batchId = Number(args.batchId);
        const resolvedTo = batchStatusToLabel(args.resolvedTo);
        const resolvedBy = String(args.resolvedBy).toLowerCase();
        eventTimestamp = toDate(args.timestamp);
        actor = resolvedBy;
        entityId = String(batchId);
        summary = `Batch #${batchId} resolved -> ${resolvedTo}: ${args.reason}`;
        await prisma.batch.updateMany({
          where: { batchId },
          data: { status: resolvedTo, flagReason: null },
        });
        await this.recordBatchEvent({
          batchId,
          eventName,
          actor: resolvedBy,
          status: resolvedTo,
          details: `Regulator resolution (${resolvedTo}): ${args.reason}`,
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        });
      }
    } else if (contractName === "ColdChainMonitor") {
      if (eventName === "TemperatureLogged") {
        const batchId = Number(args.batchId);
        const recorder = String(args.recorder).toLowerCase();
        const tempScaled = Number(args.tempScaled);
        const breach = Boolean(args.breach);
        eventTimestamp = toDate(args.readingTimestamp);
        actor = recorder;
        entityId = String(batchId);
        summary = `Temp ${(tempScaled / 10).toFixed(1)}°C at ${args.locationLabel} (${breach ? "BREACH" : "OK"})`;

        await prisma.tempLog.upsert({
          where: { txHash_logIndex: { txHash, logIndex } },
          create: {
            batchId,
            recorder,
            tempScaled,
            latScaled: Number(args.latScaled),
            lngScaled: Number(args.lngScaled),
            locationLabel: String(args.locationLabel),
            breach,
            timestamp: eventTimestamp,
            txHash,
            blockNumber,
            logIndex,
          },
          update: {},
        });
      } else if (eventName === "TemperatureBreach") {
        const batchId = Number(args.batchId);
        const tempC = (Number(args.tempScaled) / 10).toFixed(1);
        const minC = (Number(args.minTemp) / 10).toFixed(1);
        const maxC = (Number(args.maxTemp) / 10).toFixed(1);
        eventTimestamp = toDate(args.readingTimestamp);
        actor = String(args.recorder).toLowerCase();
        entityId = String(batchId);
        summary = `COLD-CHAIN BREACH on Batch #${batchId}: ${tempC}°C (Allowed ${minC}–${maxC}°C)`;
        await this.createNotification({
          severity: "danger",
          title: `Cold-Chain Breach — Batch #${batchId}`,
          message: `Recorded ${tempC}°C at ${args.locationLabel} (Allowed: ${minC}°C to ${maxC}°C). Batch auto-flagged.`,
          batchId,
          txHash,
        });
        wsHub.broadcast("ALERT", {
          kind: "TEMPERATURE_BREACH",
          batchId,
          tempC: Number(tempC),
          minC: Number(minC),
          maxC: Number(maxC),
          locationLabel: String(args.locationLabel),
          txHash,
        });
      }
    }

    // Write immutable audit record (skip pure ERC-721 Transfer/Approval noise if redundant, keep domain events)
    if (eventName !== "Transfer" && eventName !== "Approval" && eventName !== "ApprovalForAll" && eventName !== "RoleGranted" && eventName !== "RoleRevoked") {
      const audit = await prisma.auditLog.upsert({
        where: { txHash_logIndex: { txHash, logIndex } },
        create: {
          contractName,
          eventName,
          actor,
          entityId,
          summary,
          payloadJson: serializeArgs(),
          txHash,
          blockNumber,
          logIndex,
          timestamp: eventTimestamp,
        },
        update: {},
      });

      wsHub.broadcast("CHAIN_EVENT", audit);
    }
  }

  private async recordBatchEvent(data: {
    batchId: number;
    eventName: string;
    actor: string;
    fromAddress?: string;
    toAddress?: string;
    status?: string;
    details?: string;
    txHash: string;
    blockNumber: number;
    logIndex: number;
    timestamp: Date;
  }) {
    await prisma.batchEvent.upsert({
      where: { txHash_logIndex: { txHash: data.txHash, logIndex: data.logIndex } },
      create: data,
      update: {},
    });
  }

  private async createNotification(data: {
    targetRole?: string;
    targetWallet?: string;
    severity: "info" | "success" | "warning" | "danger";
    title: string;
    message: string;
    batchId?: number;
    txHash?: string;
  }) {
    const notif = await prisma.notification.create({ data });
    wsHub.broadcast("NOTIFICATION", notif);
  }
}

export const chainIndexer = new ChainEventIndexer();
