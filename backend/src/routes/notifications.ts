import { Router } from "express";
import { prisma } from "../db";

export const notificationsRouter = Router();

notificationsRouter.get("/", async (req, res, next) => {
  try {
    const { role, wallet } = req.query;
    const orClauses: Record<string, unknown>[] = [{ targetRole: null, targetWallet: null }];
    if (typeof role === "string" && role && role !== "None") {
      orClauses.push({ targetRole: role });
    }
    if (typeof wallet === "string" && wallet) {
      orClauses.push({ targetWallet: wallet.toLowerCase() });
    }

    const notifications = await prisma.notification.findMany({
      where: { OR: orClauses },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch("/:id/read", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid id" });
    const notification = await prisma.notification.update({
      where: { id },
      data: { read: true },
    });
    res.json({ notification });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/read-all", async (_req, res, next) => {
  try {
    await prisma.notification.updateMany({ where: { read: false }, data: { read: true } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
