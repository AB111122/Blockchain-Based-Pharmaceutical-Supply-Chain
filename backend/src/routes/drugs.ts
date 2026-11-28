import { Router } from "express";
import { prisma } from "../db";

export const drugsRouter = Router();

drugsRouter.get("/", async (req, res, next) => {
  try {
    const { manufacturer, search } = req.query;
    const where: Record<string, unknown> = {};
    if (typeof manufacturer === "string" && manufacturer.trim()) {
      where.manufacturer = manufacturer.toLowerCase();
    }
    if (typeof search === "string" && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { genericName: { contains: q, mode: "insensitive" } },
        { approvalNo: { contains: q, mode: "insensitive" } },
        { atcCode: { contains: q, mode: "insensitive" } },
      ];
    }

    const drugs = await prisma.drug.findMany({
      where,
      include: { _count: { select: { batches: true } } },
      orderBy: { drugId: "desc" },
    });
    res.json({ drugs });
  } catch (err) {
    next(err);
  }
});
