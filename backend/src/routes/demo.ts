import { Router } from "express";
import { z } from "zod";
import { loadDeployments } from "../config";
import {
  runColdChainBreachDemo,
  runCounterfeitScanDemo,
  runFullJourneyDemo,
  runRecallDemo,
  sendSimulatedIotReading,
} from "../services/demoService";

export const demoRouter = Router();

demoRouter.get("/config", (_req, res) => {
  const deployments = loadDeployments();
  if (!deployments) {
    return res.status(503).json({ error: "Contracts not yet deployed" });
  }
  res.json({
    network: deployments.network,
    chainId: deployments.chainId,
    deployedAt: deployments.deployedAt,
    contracts: {
      RoleRegistry: deployments.contracts.RoleRegistry.address,
      DrugRegistry: deployments.contracts.DrugRegistry.address,
      BatchManager: deployments.contracts.BatchManager.address,
      ColdChainMonitor: deployments.contracts.ColdChainMonitor.address,
    },
    demoAccounts: deployments.demoAccounts,
  });
});

demoRouter.post("/full-journey", async (_req, res, next) => {
  try {
    const result = await runFullJourneyDemo();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

demoRouter.post("/cold-chain-breach", async (_req, res, next) => {
  try {
    const result = await runColdChainBreachDemo();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

demoRouter.post("/recall", async (req, res, next) => {
  try {
    const batchId = req.body?.batchId ? Number(req.body.batchId) : undefined;
    const result = await runRecallDemo(batchId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

demoRouter.post("/counterfeit", async (_req, res, next) => {
  try {
    const result = await runCounterfeitScanDemo();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

const iotSchema = z.object({
  batchId: z.number().int().positive(),
  tempC: z.number().min(-80).max(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  locationLabel: z.string().min(2).max(120),
});

demoRouter.post("/iot-reading", async (req, res, next) => {
  try {
    const parsed = iotSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid IoT reading payload", issues: parsed.error.issues });
    }
    const result = await sendSimulatedIotReading(parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
