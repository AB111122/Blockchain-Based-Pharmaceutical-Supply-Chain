import { Router } from "express";
import { prisma } from "../db";

export const participantsRouter = Router();

participantsRouter.get("/", async (req, res, next) => {
  try {
    const { role, status, search } = req.query;
    const where: Record<string, unknown> = {};
    if (typeof role === "string" && role !== "ALL") where.role = role;
    if (typeof status === "string" && status !== "ALL") where.status = status;
    if (typeof search === "string" && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { licenseNo: { contains: q, mode: "insensitive" } },
        { wallet: { contains: q, mode: "insensitive" } },
        { location: { contains: q, mode: "insensitive" } },
      ];
    }

    const participants = await prisma.participant.findMany({
      where,
      orderBy: [{ status: "asc" }, { registeredAt: "desc" }],
    });
    res.json({ participants });
  } catch (err) {
    next(err);
  }
});

participantsRouter.get("/:wallet", async (req, res, next) => {
  try {
    const wallet = req.params.wallet.toLowerCase();
    const [participant, activity] = await Promise.all([
      prisma.participant.findUnique({ where: { wallet } }),
      prisma.auditLog.findMany({
        where: { OR: [{ actor: wallet }, { entityId: wallet }] },
        orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
        take: 30,
      }),
    ]);
    res.json({ participant, activity });
  } catch (err) {
    next(err);
  }
});
