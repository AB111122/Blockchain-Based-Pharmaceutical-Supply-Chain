import { spawn, ChildProcess } from "child_process";
import fs from "fs";
import net from "net";
import path from "path";
import { createRequire } from "module";

const rootDir = path.resolve(__dirname, "..");
const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "frontend");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const npxCmd = isWin ? "npx.cmd" : "npx";
const children: ChildProcess[] = [];
let embeddedPg: { stop: () => Promise<void> } | null = null;

function log(prefix: string, msg: string) {
  process.stdout.write(`[${prefix}] ${msg}\n`);
}

function waitForPort(host: string, port: number, timeoutMs = 45000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const socket = net.createConnection({ host, port });
      socket.once("connect", () => {
        socket.end();
        resolve();
      });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${host}:${port}`));
        } else {
          setTimeout(check, 400);
        }
      });
    };
    check();
  });
}

function runStep(label: string, cmd: string, args: string[], cwd = rootDir): Promise<void> {
  return new Promise((resolve, reject) => {
    log(label, `Running: ${cmd} ${args.join(" ")}`);
    const proc = spawn(cmd, args, { cwd, stdio: "inherit", shell: isWin });
    proc.on("error", (err) => reject(err));
    proc.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} failed with exit code ${code}`));
    });
  });
}

function spawnLongRunning(label: string, cmd: string, args: string[], cwd = rootDir): ChildProcess {
  const proc = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], shell: isWin });
  children.push(proc);
  proc.stdout?.on("data", (d: Buffer) => {
    for (const line of d.toString().split("\n")) {
      if (line.trim()) log(label, line);
    }
  });
  proc.stderr?.on("data", (d: Buffer) => {
    for (const line of d.toString().split("\n")) {
      if (line.trim()) log(label, line);
    }
  });
  proc.on("exit", (code) => {
    log(label, `exited with code ${code}`);
  });
  return proc;
}

async function startFallbackEmbeddedPostgres() {
  const req = createRequire(path.join(backendDir, "package.json"));
  const EmbeddedPostgres = req("embedded-postgres").default;
  const dataDir = path.join(backendDir, ".pgdata-dev");
  const isInit = fs.existsSync(path.join(dataDir, "PG_VERSION"));
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: process.env.POSTGRES_USER || "pharmachain",
    password: process.env.POSTGRES_PASSWORD || "pharmachain_dev",
    port: Number(process.env.POSTGRES_PORT || 5432),
    persistent: true,
  });
  if (!isInit) {
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase(process.env.POSTGRES_DB || "pharmachain");
  } catch {
    // Database already exists
  }
  embeddedPg = pg;
}

async function cleanup() {
  log("dev:all", "Shutting down all PharmaChain processes...");
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
  if (embeddedPg) {
    try {
      await embeddedPg.stop();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on("SIGINT", () => void cleanup());
process.on("SIGTERM", () => void cleanup());

async function main() {
  log("dev:all", "🚀 Booting full PharmaChain stack (Postgres + Hardhat Node + Deploy/Seed + Backend + Frontend)...");

  // 1. Ensure PostgreSQL is reachable (use existing, Docker Compose, or embedded-postgres fallback)
  try {
    await waitForPort("127.0.0.1", 5432, 1500);
    log("postgres", "PostgreSQL already listening on 127.0.0.1:5432");
  } catch {
    try {
      log("postgres", "Starting PostgreSQL via docker compose up -d postgres...");
      await runStep("postgres", "docker", ["compose", "up", "-d", "postgres"]);
      await waitForPort("127.0.0.1", 5432, 30000);
      log("postgres", "PostgreSQL (Docker) is ready.");
    } catch {
      log("postgres", "Docker unavailable — starting local embedded PostgreSQL fallback on 127.0.0.1:5432...");
      await startFallbackEmbeddedPostgres();
      await waitForPort("127.0.0.1", 5432, 30000);
      log("postgres", "PostgreSQL (embedded) is ready.");
    }
  }

  // 2. Push Prisma schema
  await runStep("prisma", npxCmd, ["prisma", "db", "push", "--accept-data-loss"], backendDir);

  // 3. Start local Hardhat node on 8545
  spawnLongRunning("hardhat-node", npxCmd, ["hardhat", "node", "--hostname", "127.0.0.1", "--port", "8545"]);
  await waitForPort("127.0.0.1", 8545, 30000);
  log("hardhat-node", "Hardhat JSON-RPC node is ready on http://127.0.0.1:8545");

  // 4. Deploy all contracts + seed demo drugs, accounts, and batches
  await runStep("deploy+seed", npxCmd, ["hardhat", "run", "scripts/deploy-and-seed.ts", "--network", "localhost"]);

  // 5. Start backend API + event indexer + WebSocket server
  spawnLongRunning("backend", npmCmd, ["run", "dev"], backendDir);
  await waitForPort("127.0.0.1", 4000, 30000);
  log("backend", "Backend API & Event Indexer listening on http://127.0.0.1:4000");

  // 6. Start Vite React frontend
  spawnLongRunning("frontend", npmCmd, ["run", "dev"], frontendDir);
  await waitForPort("127.0.0.1", 5173, 30000);

  log("dev:all", "=================================================================");
  log("dev:all", "✅ PharmaChain is LIVE!");
  log("dev:all", "   Frontend:     http://localhost:5173");
  log("dev:all", "   Backend API:  http://localhost:4000/api/health");
  log("dev:all", "   WebSocket:    ws://localhost:4000/ws");
  log("dev:all", "   Hardhat RPC:  http://127.0.0.1:8545 (Chain ID: 31337)");
  log("dev:all", "=================================================================");
}

main().catch((err) => {
  console.error("[dev:all] Startup failed:", err);
  void cleanup();
});
