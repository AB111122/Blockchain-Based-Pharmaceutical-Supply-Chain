import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { batchStatusToLabel, getReadOnlyContracts } from "../blockchain/provider";
import { buildUnitMerkleTree } from "../../../shared/merkle";
import { chainIndexer } from "../blockchain/indexer";

export const batchesRouter = Router();

batchesRouter.get("/", async (req, res, next) => {
  try {
    const { status, owner, manufacturer, pendingTo, search } = req.query;
    const where: Record<string, unknown> = {};
    if (typeof status === "string" && status !== "ALL") where.status = status;
    if (typeof owner === "string" && owner.trim()) where.currentOwner = owner.toLowerCase();
    if (typeof manufacturer === "string" && manufacturer.trim()) {
      where.manufacturer = manufacturer.toLowerCase();
    }
    if (typeof pendingTo === "string" && pendingTo.trim()) {
      where.pendingTo = pendingTo.toLowerCase();
    }
    if (typeof search === "string" && search.trim()) {
      const q = search.trim();
      const num = Number(q);
      where.OR = [
        ...(Number.isInteger(num) ? [{ batchId: num }] : []),
        { certificateCID: { contains: q, mode: "insensitive" } },
        { drug: { name: { contains: q, mode: "insensitive" } } },
        { drug: { genericName: { contains: q, mode: "insensitive" } } },
      ];
    }

    const [batches, participants] = await Promise.all([
      prisma.batch.findMany({
        where,
        include: {
          drug: true,
          tempLogs: { orderBy: { timestamp: "desc" }, take: 5 },
          recallAcks: true,
        },
        orderBy: { batchId: "desc" },
      }),
      prisma.participant.findMany(),
    ]);

    const pMap = new Map(participants.map((p) => [p.wallet.toLowerCase(), p]));
    const enriched = batches.map((b) => ({
      ...b,
      manufacturerInfo: pMap.get(b.manufacturer.toLowerCase()) || null,
      ownerInfo: pMap.get(b.currentOwner.toLowerCase()) || null,
      pendingToInfo: b.pendingTo ? pMap.get(b.pendingTo.toLowerCase()) || null : null,
      hasBreach: b.tempLogs.some((t) => t.breach),
      unitSerials: b.unitSerialsJson ? (JSON.parse(b.unitSerialsJson) as string[]) : [],
    }));

    res.json({ batches: enriched });
  } catch (err) {
    next(err);
  }
});

batchesRouter.get("/:batchId", async (req, res, next) => {
  try {
    const batchId = Number(req.params.batchId);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: "Invalid batchId" });
    }

    // Ensure indexer is caught up before returning details
    await chainIndexer.syncOnce();

    const [batch, participants] = await Promise.all([
      prisma.batch.findUnique({
        where: { batchId },
        include: {
          drug: true,
          events: { orderBy: [{ blockNumber: "asc" }, { logIndex: "asc" }] },
          tempLogs: { orderBy: [{ timestamp: "asc" }, { logIndex: "asc" }] },
          recallAcks: true,
        },
      }),
      prisma.participant.findMany(),
    ]);

    // Live on-chain verification (source of truth)
    let onChainVerification = null;
    try {
      const { batchManager } = getReadOnlyContracts();
      const v = await batchManager.verifyBatch(BigInt(batchId));
      onChainVerification = {
        exists: v.exists,
        authentic: v.authentic,
        owner: v.owner,
        status: batchStatusToLabel(v.status),
        isExpired: v.isExpired,
        isRecalled: v.isRecalled,
        expiryDate: Number(v.expiryDate),
        historyLength: Number(v.historyLength),
      };
    } catch {
      // RPC temporarily unavailable
    }

    if (!batch) {
      return res.status(404).json({
        error: "Batch not found",
        onChainVerification,
      });
    }

    const pMap = new Map(participants.map((p) => [p.wallet.toLowerCase(), p]));
    const unitSerials = batch.unitSerialsJson
      ? (JSON.parse(batch.unitSerialsJson) as string[])
      : [];

    // Check dispense status for each known serial directly from chain if small enough
    const unitStates: { serial: string; valid: boolean; dispensed: boolean }[] = [];
    if (unitSerials.length > 0 && unitSerials.length <= 100) {
      try {
        const { batchManager } = getReadOnlyContracts();
        const tree = buildUnitMerkleTree(batchId, unitSerials);
        for (const serial of unitSerials) {
          const proof = tree.getProof(serial);
          const [valid, dispensed] = await batchManager.verifyUnit(BigInt(batchId), serial, proof);
          unitStates.push({ serial, valid, dispensed });
        }
      } catch {
        // Fallback if RPC error
      }
    }

    res.json({
      batch: {
        ...batch,
        manufacturerInfo: pMap.get(batch.manufacturer.toLowerCase()) || null,
        ownerInfo: pMap.get(batch.currentOwner.toLowerCase()) || null,
        pendingToInfo: batch.pendingTo ? pMap.get(batch.pendingTo.toLowerCase()) || null : null,
        events: batch.events.map((e) => ({
          ...e,
          actorInfo: pMap.get(e.actor.toLowerCase()) || null,
        })),
        recallAcks: batch.recallAcks.map((a) => ({
          ...a,
          holderInfo: pMap.get(a.holder.toLowerCase()) || null,
        })),
        unitSerials,
        unitStates,
      },
      onChainVerification,
    });
  } catch (err) {
    next(err);
  }
});

const serialsSchema = z.object({
  serials: z.array(z.string().min(1)).min(1).max(5000),
});

/**
 * Registers the client-generated unit serial list off-chain ONLY if its Merkle root matches the on-chain unitsMerkleRoot.
 */
batchesRouter.post("/:batchId/serials", async (req, res, next) => {
  try {
    const batchId = Number(req.params.batchId);
    const parsed = serialsSchema.safeParse(req.body);
    if (!Number.isInteger(batchId) || batchId <= 0 || !parsed.success) {
      return res.status(400).json({ error: "Invalid batchId or serials list" });
    }

    await chainIndexer.syncOnce();
    const { batchManager } = getReadOnlyContracts();
    const onChainBatch = await batchManager.getBatch(BigInt(batchId));
    const tree = buildUnitMerkleTree(batchId, parsed.data.serials);

    if (tree.root.toLowerCase() !== onChainBatch.unitsMerkleRoot.toLowerCase()) {
      return res.status(400).json({
        error: "Provided serials do not match the on-chain unitsMerkleRoot",
      });
    }

    await prisma.batch.updateMany({
      where: { batchId },
      data: { unitSerialsJson: JSON.stringify(parsed.data.serials) },
    });

    res.json({ saved: true, count: parsed.data.serials.length, merkleRoot: tree.root });
  } catch (err) {
    next(err);
  }
});

batchesRouter.get("/:batchId/events", async (req, res, next) => {
  try {
    const batchId = Number(req.params.batchId);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return res.status(400).json({ error: "Invalid batchId" });
    }
    const batch = await prisma.batch.findUnique({
      where: { batchId },
      select: { batchId: true },
    });
    if (!batch) {
      return res.status(404).json({ error: "Batch not found" });
    }

    const [events, tempLogs, recallAcks] = await Promise.all([
      prisma.batchEvent.findMany({
        where: { batchId },
        orderBy: [{ blockNumber: "asc" }, { logIndex: "asc" }],
      }),
      prisma.tempLog.findMany({
        where: { batchId },
        orderBy: [{ timestamp: "asc" }, { logIndex: "asc" }],
      }),
      prisma.recallAck.findMany({
        where: { batchId },
        orderBy: { timestamp: "asc" },
      }),
    ]);

    res.json({ batchId, events, tempLogs, recallAcks });
  } catch (err) {
    next(err);
  }
});
