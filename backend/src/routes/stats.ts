import { Router } from "express";
import { prisma } from "../db";
import { loadDeployments } from "../config";
import { getIpfsStatus } from "../services/ipfs";

export const statsRouter = Router();

async function handleOverview(
  _req: import("express").Request,
  res: import("express").Response,
  next: import("express").NextFunction,
) {
  try {
    const [
      totalBatches,
      totalDrugs,
      totalScans,
      suspiciousScans,
      participants,
      batches,
      recentEvents,
      tempBreaches,
    ] = await Promise.all([
      prisma.batch.count(),
      prisma.drug.count(),
      prisma.scanEvent.count(),
      prisma.scanEvent.count({ where: { suspicious: true } }),
      prisma.participant.findMany(),
      prisma.batch.findMany({ include: { drug: true } }),
      prisma.auditLog.findMany({ orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }], take: 20 }),
      prisma.tempLog.count({ where: { breach: true } }),
    ]);

    const activeParticipants = participants.filter((p) => p.status === "Approved").length;
    const pendingParticipants = participants.filter((p) => p.status === "Pending").length;
    const recalls = batches.filter((b) => b.status === "Recalled").length;
    const flagged = batches.filter((b) => b.status === "Flagged" || b.status === "Rejected").length;
    const expired = batches.filter(
      (b) => b.status === "Expired" || new Date(b.expiryDate).getTime() <= Date.now(),
    ).length;
    const healthy = Math.max(0, totalBatches - recalls - flagged - expired);

    const participantsByRoleMap: Record<string, number> = {};
    for (const p of participants.filter((x) => x.status === "Approved")) {
      participantsByRoleMap[p.role] = (participantsByRoleMap[p.role] || 0) + 1;
    }
    const participantsByRole = Object.entries(participantsByRoleMap).map(([role, count]) => ({
      role,
      count,
    }));

    const batchesByStatusMap: Record<string, number> = {};
    const batchesByMonthMap: Record<string, number> = {};
    const regionMap: Record<string, number> = {};

    const participantByWallet = new Map(participants.map((p) => [p.wallet.toLowerCase(), p]));

    for (const b of batches) {
      batchesByStatusMap[b.status] = (batchesByStatusMap[b.status] || 0) + 1;
      const monthKey = new Date(b.createdAt).toISOString().slice(0, 7);
      batchesByMonthMap[monthKey] = (batchesByMonthMap[monthKey] || 0) + 1;
      const ownerLoc = participantByWallet.get(b.currentOwner.toLowerCase())?.location || "Unknown";
      const region = ownerLoc.split(",").slice(-2).join(",").trim() || ownerLoc;
      regionMap[region] = (regionMap[region] || 0) + 1;
    }

    const indexerState = await prisma.indexerState.findUnique({ where: { id: "main" } });
    const deployments = loadDeployments();

    res.json({
      kpis: {
        totalBatches,
        totalDrugs,
        verifiedScans: totalScans,
        suspiciousScans,
        activeParticipants,
        pendingParticipants,
        recalls,
        flagged,
        expired,
        healthy,
        tempBreaches,
      },
      charts: {
        participantsByRole,
        batchesByStatus: Object.entries(batchesByStatusMap).map(([status, count]) => ({
          status,
          count,
        })),
        batchesByMonth: Object.entries(batchesByMonthMap)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, count]) => ({ month, count })),
        healthBreakdown: [
          { name: "Healthy", value: healthy, color: "#10b981" },
          { name: "Flagged / Rejected", value: flagged, color: "#f59e0b" },
          { name: "Recalled", value: recalls, color: "#ef4444" },
          { name: "Expired", value: expired, color: "#64748b" },
        ],
        regionalDistribution: Object.entries(regionMap).map(([region, batchesCount]) => ({
          region,
          batches: batchesCount,
        })),
      },
      recentActivity: recentEvents,
      indexer: {
        lastProcessedBlock: indexerState?.lastProcessedBlock ?? 0,
        chainId: deployments?.chainId ?? 31337,
        network: deployments?.network ?? "localhost",
      },
      ipfs: getIpfsStatus(),
    });
  } catch (err) {
    next(err);
  }
}

statsRouter.get("/", handleOverview);
statsRouter.get("/overview", handleOverview);
