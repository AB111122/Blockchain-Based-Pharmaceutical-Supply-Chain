import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { execSync } from "child_process";
import request from "supertest";
import WebSocket from "ws";
import EmbeddedPostgres from "embedded-postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";

const TEST_PG_PORT = 5439;
const TEST_PG_USER = "pharmachain";
const TEST_PG_PASS = "pharmachain_test";
const TEST_PG_DB = "pharmachain_test";

let pg: EmbeddedPostgres | null = null;
let pgDataDir = "";
let app: Express;
let prisma: PrismaClient;
let server: http.Server;
let baseWsUrl = "";

beforeAll(async () => {
  pgDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pharmachain-pg-test-"));
  pg = new EmbeddedPostgres({
    databaseDir: pgDataDir,
    user: TEST_PG_USER,
    password: TEST_PG_PASS,
    port: TEST_PG_PORT,
    persistent: false,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase(TEST_PG_DB);

  const dbUrl = `postgresql://${TEST_PG_USER}:${TEST_PG_PASS}@127.0.0.1:${TEST_PG_PORT}/${TEST_PG_DB}?schema=public`;
  process.env.DATABASE_URL = dbUrl;

  const backendDir = path.resolve(__dirname, "..");
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });

  const dbMod = await import("../src/db");
  prisma = dbMod.prisma;
  const appMod = await import("../src/app");
  app = appMod.createApp();
  const wsMod = await import("../src/services/websocket");

  server = http.createServer(app);
  wsMod.wsHub.attach(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind test HTTP/WS server");
  }
  baseWsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  // Seed deterministic relational fixtures matching indexed blockchain state
  const now = new Date();
  const future = new Date(Date.now() + 86400 * 180 * 1000);
  const soon = new Date(Date.now() + 86400 * 5 * 1000);

  await prisma.indexerState.create({
    data: {
      id: "main",
      chainId: 31337,
      lastProcessedBlock: 42,
      lastBlockHash: "0x" + "ab".repeat(32),
      deploymentAddress: "0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0",
    },
  });

  await prisma.participant.createMany({
    data: [
      {
        wallet: "0x1111111111111111111111111111111111111111",
        name: "NovaBio Pharma Labs",
        licenseNo: "MFG-US-001",
        role: "Manufacturer",
        location: "Boston, MA, USA",
        status: "Approved",
        registeredAt: now,
        updatedAt: now,
        txHash: "0x" + "11".repeat(32),
      },
      {
        wallet: "0x2222222222222222222222222222222222222222",
        name: "Metro Care Hospital Pharmacy",
        licenseNo: "PHM-US-004",
        role: "Pharmacy",
        location: "San Francisco, CA, USA",
        status: "Approved",
        registeredAt: now,
        updatedAt: now,
        txHash: "0x" + "22".repeat(32),
      },
      {
        wallet: "0x3333333333333333333333333333333333333333",
        name: "Apex Pending Pharmacy",
        licenseNo: "PHM-TX-088",
        role: "Pharmacy",
        location: "Austin, TX, USA",
        status: "Pending",
        registeredAt: now,
        updatedAt: now,
        txHash: "0x" + "33".repeat(32),
      },
    ],
  });

  await prisma.drug.create({
    data: {
      drugId: 1,
      manufacturer: "0x1111111111111111111111111111111111111111",
      name: "Insulin glargine 100IU/mL",
      genericName: "Insulin glargine",
      dosageForm: "Injection Pen",
      strength: "100IU/mL",
      storageConditions: "2°C to 8°C",
      approvalNo: "BLA-2026-INS-100",
      atcCode: "A10AE04",
      active: true,
      registeredAt: now,
      txHash: "0x" + "44".repeat(32),
    },
  });

  await prisma.batch.createMany({
    data: [
      {
        batchId: 1,
        drugId: 1,
        manufacturer: "0x1111111111111111111111111111111111111111",
        currentOwner: "0x2222222222222222222222222222222222222222",
        mfgDate: now,
        expiryDate: future,
        quantity: 20,
        remainingQuantity: 16,
        minTemp: 20,
        maxTemp: 80,
        status: "PartiallyDispensed",
        certificateCID: "bafydevcert0001insulinglarginecoa2026verified",
        unitsMerkleRoot: "0x" + "aa".repeat(32),
        createdAt: now,
        txHash: "0x" + "55".repeat(32),
        unitSerialsJson: JSON.stringify(["PHC-B0001-U00001", "PHC-B0001-U00002"]),
      },
      {
        batchId: 2,
        drugId: 1,
        manufacturer: "0x1111111111111111111111111111111111111111",
        currentOwner: "0x1111111111111111111111111111111111111111",
        mfgDate: now,
        expiryDate: soon,
        quantity: 10,
        remainingQuantity: 10,
        minTemp: 20,
        maxTemp: 80,
        status: "Recalled",
        certificateCID: "bafydevcert0002recall",
        unitsMerkleRoot: "0x" + "bb".repeat(32),
        recallReason: "Stability Deviation",
        createdAt: now,
        txHash: "0x" + "66".repeat(32),
      },
    ],
  });

  await prisma.batchEvent.create({
    data: {
      batchId: 1,
      eventName: "BatchCreated",
      actor: "0x1111111111111111111111111111111111111111",
      status: "Manufactured",
      details: "Batch minted with 20 serialized units",
      txHash: "0x" + "55".repeat(32),
      blockNumber: 10,
      logIndex: 0,
      timestamp: now,
    },
  });

  await prisma.tempLog.create({
    data: {
      batchId: 1,
      recorder: "0x2222222222222222222222222222222222222222",
      tempScaled: 154,
      latScaled: 40735700,
      lngScaled: -74172400,
      locationLabel: "Newark Reefer Bay",
      breach: true,
      timestamp: now,
      txHash: "0x" + "77".repeat(32),
      blockNumber: 15,
      logIndex: 1,
    },
  });

  await prisma.auditLog.create({
    data: {
      contractName: "BatchManager",
      eventName: "BatchCreated",
      actor: "0x1111111111111111111111111111111111111111",
      entityId: "1",
      summary: "Minted Batch #1 (20 units)",
      payloadJson: JSON.stringify({ batchId: "1", quantity: "20" }),
      txHash: "0x" + "55".repeat(32),
      blockNumber: 10,
      logIndex: 0,
      timestamp: now,
    },
  });

  await prisma.notification.create({
    data: {
      targetRole: "Admin",
      severity: "info",
      title: "New Participant Registration Request",
      message: "Apex Pending Pharmacy requested Pharmacy access.",
      read: false,
    },
  });
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (prisma) {
    await prisma.$disconnect();
  }
  if (pg) {
    await pg.stop();
  }
  if (pgDataDir && fs.existsSync(pgDataDir)) {
    try {
      fs.rmSync(pgDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {
      // Ignore transient Windows file lock on temp dir cleanup
    }
  }
});

describe("PharmaChain Backend REST & WebSocket API", () => {
  it("GET /api/health returns database-backed ok status", async () => {
    const res = await request(app).get("/api/health").expect(200);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.timestamp).toBe("string");
  });

  it("GET /api/participants & /api/participants/:wallet support filtering and activity lookup", async () => {
    const all = await request(app).get("/api/participants").expect(200);
    expect(all.body.participants).toHaveLength(3);

    const pending = await request(app).get("/api/participants?status=Pending").expect(200);
    expect(pending.body.participants).toHaveLength(1);
    expect(pending.body.participants[0].name).toBe("Apex Pending Pharmacy");

    const search = await request(app).get("/api/participants?role=Manufacturer&search=NovaBio").expect(200);
    expect(search.body.participants).toHaveLength(1);

    const detail = await request(app)
      .get("/api/participants/0x1111111111111111111111111111111111111111")
      .expect(200);
    expect(detail.body.participant.licenseNo).toBe("MFG-US-001");
    expect(detail.body.activity.length).toBeGreaterThanOrEqual(1);
  });

  it("GET /api/drugs lists formulations with batch counts", async () => {
    const res = await request(app).get("/api/drugs?search=Insulin").expect(200);
    expect(res.body.drugs).toHaveLength(1);
    expect(res.body.drugs[0]._count.batches).toBe(2);
  });

  it("GET /api/batches, /api/batches/:batchId, and /api/batches/:batchId/events return enriched data", async () => {
    const list = await request(app).get("/api/batches").expect(200);
    expect(list.body.batches).toHaveLength(2);
    expect(list.body.batches.find((b: { batchId: number }) => b.batchId === 1).hasBreach).toBe(true);

    const filtered = await request(app).get("/api/batches?status=Recalled").expect(200);
    expect(filtered.body.batches).toHaveLength(1);
    expect(filtered.body.batches[0].batchId).toBe(2);

    const detail = await request(app).get("/api/batches/1").expect(200);
    expect(detail.body.batch.batchId).toBe(1);
    expect(detail.body.batch.events).toHaveLength(1);
    expect(detail.body.batch.tempLogs).toHaveLength(1);
    expect(detail.body.batch.unitSerials).toEqual(["PHC-B0001-U00001", "PHC-B0001-U00002"]);

    const events = await request(app).get("/api/batches/1/events").expect(200);
    expect(events.body.batchId).toBe(1);
    expect(events.body.events).toHaveLength(1);
    expect(events.body.tempLogs).toHaveLength(1);

    await request(app).get("/api/batches/invalid").expect(400);
    await request(app).get("/api/batches/9999").expect(404);
    await request(app).get("/api/batches/9999/events").expect(404);
    await request(app).post("/api/batches/1/serials").send({ serials: [] }).expect(400);
  });

  it("GET /api/events, /api/audit, and /api/audit/export.csv serve immutable audit logs", async () => {
    const audit = await request(app).get("/api/audit?contractName=BatchManager").expect(200);
    expect(audit.body.logs).toHaveLength(1);

    const eventsAlias = await request(app).get("/api/events?search=Minted").expect(200);
    expect(eventsAlias.body.logs).toHaveLength(1);

    const csv = await request(app).get("/api/audit/export.csv").expect(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain("ID,Timestamp,Block,Contract,Event,Actor,EntityID,Summary,TxHash");
    expect(csv.text).toContain("BatchCreated");
  });

  it("GET /api/alerts aggregates temperature breaches, near-expiry stock, recalls, and suspicious scans", async () => {
    const res = await request(app).get("/api/alerts").expect(200);
    expect(res.body.tempBreaches).toHaveLength(1);
    expect(res.body.recalls).toHaveLength(1);
    expect(res.body.expiredStock.length).toBeGreaterThanOrEqual(1);
  });

  it("POST /api/scans validates input, persists scans, and broadcasts ALERT + NOTIFICATION over WebSocket", async () => {
    await request(app).post("/api/scans").send({ batchIdInput: "" }).expect(400);

    const wsMessages: Array<{ type: string; data: unknown }> = [];
    const ws = new WebSocket(baseWsUrl);

    await new Promise<void>((resolve, reject) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; data: unknown };
        wsMessages.push(msg);
        if (msg.type === "INDEXER_STATUS") resolve();
      });
      ws.on("error", reject);
    });

    // Authentic scan -> no alert broadcast
    const okScan = await request(app)
      .post("/api/scans")
      .send({ batchIdInput: "1", batchId: 1, unitSerial: "PHC-B0001-U00001", verdict: "AUTHENTIC" })
      .expect(201);
    expect(okScan.body.scan.suspicious).toBe(false);

    // Suspicious scan -> creates notification + broadcasts ALERT and NOTIFICATION
    const badScan = await request(app)
      .post("/api/scans")
      .send({
        batchIdInput: "999888",
        unitSerial: "PHC-FAKE-001",
        verdict: "SUSPICIOUS",
        reason: "Batch ID not found on-chain",
      })
      .expect(201);
    expect(badScan.body.scan.suspicious).toBe(true);

    // Wait briefly for WebSocket delivery
    await new Promise((r) => setTimeout(r, 150));
    ws.close();

    const types = wsMessages.map((m) => m.type);
    expect(types).toContain("INDEXER_STATUS");
    expect(types).toContain("NOTIFICATION");
    expect(types).toContain("ALERT");

    const suspiciousList = await request(app).get("/api/scans?suspicious=true").expect(200);
    expect(suspiciousList.body.scans).toHaveLength(1);
    expect(suspiciousList.body.scans[0].batchIdInput).toBe("999888");
  });

  it("GET/PATCH/POST /api/notifications manages role-scoped notifications", async () => {
    const list = await request(app).get("/api/notifications?role=Admin").expect(200);
    expect(list.body.notifications.length).toBeGreaterThanOrEqual(2);
    const firstId = list.body.notifications[0].id as number;

    const marked = await request(app).patch(`/api/notifications/${firstId}/read`).expect(200);
    expect(marked.body.notification.read).toBe(true);

    await request(app).patch("/api/notifications/999999/read").expect(404);
    await request(app).patch("/api/notifications/abc/read").expect(400);

    await request(app).post("/api/notifications/read-all").expect(200);
    const afterAll = await request(app).get("/api/notifications?role=Admin").expect(200);
    expect(afterAll.body.notifications.every((n: { read: boolean }) => n.read)).toBe(true);
  });

  it("GET /api/stats/overview and /api/analytics return KPIs, charts, and indexer metadata", async () => {
    const stats = await request(app).get("/api/stats/overview").expect(200);
    expect(stats.body.kpis.totalBatches).toBe(2);
    expect(stats.body.kpis.totalDrugs).toBe(1);
    expect(stats.body.kpis.tempBreaches).toBe(1);
    expect(stats.body.indexer.lastProcessedBlock).toBe(42);
    expect(Array.isArray(stats.body.charts.healthBreakdown)).toBe(true);

    const analytics = await request(app).get("/api/analytics").expect(200);
    expect(analytics.body.kpis.totalBatches).toBe(2);
  });

  it("GET/POST /api/ipfs supports status, JSON upload, multipart file upload, and CID retrieval", async () => {
    const status = await request(app).get("/api/ipfs/status").expect(200);
    expect(["dev-local", "pinata"]).toContain(status.body.mode);

    await request(app).post("/api/ipfs/upload").send({}).expect(400);

    const jsonUpload = await request(app)
      .post("/api/ipfs/upload")
      .send({ json: { batch: 1, assay: "99.8%" }, filename: "coa-batch-1.json" })
      .expect(201);
    expect(jsonUpload.body.cid).toMatch(/^bafydev/);

    const fetchedJson = await request(app).get(`/api/ipfs/${jsonUpload.body.cid}`).expect(200);
    expect(fetchedJson.text).toContain("99.8%");

    const fileUpload = await request(app)
      .post("/api/ipfs/upload")
      .attach("file", Buffer.from("GMP Certificate PDF bytes"), "coa.pdf")
      .expect(201);
    expect(fileUpload.body.filename).toBe("coa.pdf");
    expect(fileUpload.body.size).toBeGreaterThan(0);

    const fetchedFile = await request(app).get(`/api/ipfs/${fileUpload.body.cid}`).expect(200);
    expect(Buffer.from(fetchedFile.body).toString("utf8")).toBe("GMP Certificate PDF bytes");

    await request(app).get("/api/ipfs/bafydevdoesnotexist").expect(404);
  });
});
