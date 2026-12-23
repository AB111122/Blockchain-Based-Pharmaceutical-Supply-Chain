import "./modulePaths";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { prisma } from "./db";
import { chainIndexer } from "./blockchain/indexer";
import { statsRouter } from "./routes/stats";
import { participantsRouter } from "./routes/participants";
import { drugsRouter } from "./routes/drugs";
import { batchesRouter } from "./routes/batches";
import { scansRouter } from "./routes/scans";
import { alertsRouter } from "./routes/alerts";
import { auditRouter } from "./routes/audit";
import { ipfsRouter } from "./routes/ipfs";
import { notificationsRouter } from "./routes/notifications";
import { demoRouter } from "./routes/demo";

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "10mb" }));

  // In Vercel serverless mode there is no persistent background polling interval;
  // perform a throttled on-demand indexer catch-up on incoming API reads.
  if (process.env.VERCEL) {
    let lastSyncAt = 0;
    app.use("/api", async (req, _res, next) => {
      const now = Date.now();
      if (req.method === "GET" && req.path !== "/health" && now - lastSyncAt > 5000) {
        lastSyncAt = now;
        try {
          await chainIndexer.syncOnce();
        } catch {
          // Non-fatal: continue serving mirrored PostgreSQL state
        }
      }
      next();
    });
  }

  app.get("/api/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: "ok", timestamp: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({ status: "error", error: String(err) });
    }
  });

  app.use("/api/stats", statsRouter);
  app.use("/api/analytics", statsRouter);
  app.use("/api/participants", participantsRouter);
  app.use("/api/drugs", drugsRouter);
  app.use("/api/batches", batchesRouter);
  app.use("/api/scans", scansRouter);
  app.use("/api/alerts", alertsRouter);
  app.use("/api/audit", auditRouter);
  app.use("/api/events", auditRouter);
  app.use("/api/ipfs", ipfsRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/demo", demoRouter);

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const message = err instanceof Error ? err.message : "Internal server error";
      console.error("[API Error]", message);
      res.status(500).json({ error: message });
    },
  );

  return app;
}
