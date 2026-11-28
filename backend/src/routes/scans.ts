import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { wsHub } from "../services/websocket";

export const scansRouter = Router();

const scanSchema = z.object({
  batchIdInput: z.string().min(1),
  batchId: z.number().int().positive().nullable().optional(),
  unitSerial: z.string().nullable().optional(),
  verdict: z.enum(["AUTHENTIC", "SUSPICIOUS", "RECALLED", "EXPIRED", "FLAGGED"]),
  reason: z.string().nullable().optional(),
  locationHint: z.string().nullable().optional(),
});

scansRouter.post("/", async (req, res, next) => {
  try {
    const parsed = scanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid scan payload", issues: parsed.error.issues });
    }

    const { batchIdInput, batchId, unitSerial, verdict, reason, locationHint } = parsed.data;
    const suspicious = verdict !== "AUTHENTIC";

    let validBatchId: number | null = null;
    if (batchId) {
      const existing = await prisma.batch.findUnique({ where: { batchId } });
      if (existing) validBatchId = batchId;
    }

    const scan = await prisma.scanEvent.create({
      data: {
        batchIdInput,
        batchId: validBatchId,
        unitSerial: unitSerial || null,
        verdict,
        suspicious,
        reason: reason || null,
        locationHint: locationHint || "Public Verify Portal",
        userAgent: req.get("user-agent") || null,
      },
    });

    if (suspicious) {
      const notif = await prisma.notification.create({
        data: {
          targetRole: "Admin",
          severity: verdict === "SUSPICIOUS" || verdict === "RECALLED" ? "danger" : "warning",
          title: `${verdict} Verification Scan Alert`,
          message: `Scan for input "${batchIdInput}"${unitSerial ? ` (serial ${unitSerial})` : ""} returned ${verdict}${reason ? `: ${reason}` : ""}.`,
          batchId: validBatchId,
        },
      });
      wsHub.broadcast("NOTIFICATION", notif);
      wsHub.broadcast("ALERT", scan);
    }

    res.status(201).json({ scan });
  } catch (err) {
    next(err);
  }
});

scansRouter.get("/", async (req, res, next) => {
  try {
    const suspiciousOnly = req.query.suspicious === "true";
    const scans = await prisma.scanEvent.findMany({
      where: suspiciousOnly ? { suspicious: true } : undefined,
      orderBy: { scannedAt: "desc" },
      take: 100,
    });
    res.json({ scans });
  } catch (err) {
    next(err);
  }
});
