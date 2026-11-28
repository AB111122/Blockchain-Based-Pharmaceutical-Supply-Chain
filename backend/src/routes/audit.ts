import { Router } from "express";
import { prisma } from "../db";

export const auditRouter = Router();

auditRouter.get("/", async (req, res, next) => {
  try {
    const { contractName, eventName, search, limit } = req.query;
    const where: Record<string, unknown> = {};
    if (typeof contractName === "string" && contractName !== "ALL") {
      where.contractName = contractName;
    }
    if (typeof eventName === "string" && eventName !== "ALL") {
      where.eventName = eventName;
    }
    if (typeof search === "string" && search.trim()) {
      const q = search.trim();
      where.OR = [
        { summary: { contains: q, mode: "insensitive" } },
        { txHash: { contains: q, mode: "insensitive" } },
        { actor: { contains: q, mode: "insensitive" } },
        { entityId: { contains: q, mode: "insensitive" } },
      ];
    }

    const take = Math.min(Number(limit || 200), 1000);
    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
      take,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

auditRouter.get("/export.csv", async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
      take: 1000,
    });

    const escapeCsv = (val: string | number | null | undefined) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;

    const header = [
      "ID",
      "Timestamp",
      "Block",
      "Contract",
      "Event",
      "Actor",
      "EntityID",
      "Summary",
      "TxHash",
    ].join(",");

    const rows = logs.map((l) =>
      [
        l.id,
        l.timestamp.toISOString(),
        l.blockNumber,
        l.contractName,
        l.eventName,
        l.actor || "",
        l.entityId || "",
        l.summary,
        l.txHash,
      ]
        .map(escapeCsv)
        .join(","),
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="pharmachain-audit-log.csv"');
    res.send([header, ...rows].join("\n"));
  } catch (err) {
    next(err);
  }
});
