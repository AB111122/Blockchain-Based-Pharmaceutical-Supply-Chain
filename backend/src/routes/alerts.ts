import { Router } from "express";
import { prisma } from "../db";

export const alertsRouter = Router();

alertsRouter.get("/", async (_req, res, next) => {
  try {
    const now = new Date();
    const soon = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30); // 30 days

    const [tempBreaches, expiredOrNearBatches, suspiciousScans, recalledBatches] =
      await Promise.all([
        prisma.tempLog.findMany({
          where: { breach: true },
          include: { batch: { include: { drug: true } } },
          orderBy: { timestamp: "desc" },
          take: 50,
        }),
        prisma.batch.findMany({
          where: {
            OR: [{ status: "Expired" }, { expiryDate: { lte: soon } }],
            NOT: { status: "Dispensed" },
          },
          include: { drug: true },
          orderBy: { expiryDate: "asc" },
        }),
        prisma.scanEvent.findMany({
          where: { suspicious: true },
          orderBy: { scannedAt: "desc" },
          take: 50,
        }),
        prisma.batch.findMany({
          where: { status: "Recalled" },
          include: { drug: true, recallAcks: true },
          orderBy: { updatedAt: "desc" },
        }),
      ]);

    const participants = await prisma.participant.findMany();
    const pMap = new Map(participants.map((p) => [p.wallet.toLowerCase(), p]));

    res.json({
      tempBreaches,
      expiredStock: expiredOrNearBatches.map((b) => ({
        ...b,
        isExpired: b.status === "Expired" || new Date(b.expiryDate) <= now,
        ownerInfo: pMap.get(b.currentOwner.toLowerCase()) || null,
      })),
      suspiciousScans,
      recalls: recalledBatches.map((b) => ({
        ...b,
        ownerInfo: pMap.get(b.currentOwner.toLowerCase()) || null,
        recallAcks: b.recallAcks.map((a) => ({
          ...a,
          holderInfo: pMap.get(a.holder.toLowerCase()) || null,
        })),
      })),
    });
  } catch (err) {
    next(err);
  }
});
