import { spawn, ChildProcess } from "child_process";
import net from "net";
import path from "path";

const rootDir = path.resolve(__dirname, "..");
const children: ChildProcess[] = [];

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
    const proc = spawn(cmd, args, { cwd, stdio: "inherit", shell: false });
    proc.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} failed with exit code ${code}`));
    });
  });
}

function spawnLongRunning(label: string, cmd: string, args: string[], cwd = rootDir): ChildProcess {
  const proc = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], shell: false });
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

function cleanup() {
  log("dev:all", "Shutting down all PharmaChain processes...");
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);

async function main() {
  log("dev:all", "🚀 Booting full PharmaChain stack (Postgres + Hardhat Node + Deploy/Seed + Backend + Frontend)...");

  // 1. Ensure PostgreSQL is reachable (start docker-compose if not already listening on 5432)
  try {
    await waitForPort("127.0.0.1", 5432, 1500);
    log("postgres", "PostgreSQL already listening on 127.0.0.1:5432");
  } catch {
    log("postgres", "Starting PostgreSQL via docker compose up -d postgres...");
    await runStep("postgres", "docker", ["compose", "up", "-d", "postgres"]);
    await waitForPort("127.0.0.1", 5432, 30000);
    log("postgres", "PostgreSQL is ready.");
  }

  // 2. Push Prisma schema
  await runStep("prisma", "npx", ["prisma", "db", "push", "--accept-data-loss"], path.join(rootDir, "backend"));

  // 3. Start local Hardhat node on 8545
  spawnLongRunning("hardhat-node", "npx", ["hardhat", "node", "--hostname", "127.0.0.1", "--port", "8545"]);
  await waitForPort("127.0.0.1", 8545, 30000);
  log("hardhat-node", "Hardhat JSON-RPC node is ready on http://127.0.0.1:8545");

  // 4. Deploy all contracts + seed demo drugs, accounts, and batches
  await runStep("deploy+seed", "npx", ["hardhat", "run", "scripts/deploy-and-seed.ts", "--network", "localhost"]);

  // 5. Start backend API + event indexer + WebSocket server
  spawnLongRunning("backend", "npm", ["run", "dev"], path.join(rootDir, "backend"));
  await waitForPort("127.0.0.1", 4000, 30000);
  log("backend", "Backend API & Event Indexer listening on http://127.0.0.1:4000");

  // 6. Start Vite React frontend
  spawnLongRunning("frontend", "npm", ["run", "dev"], path.join(rootDir, "frontend"));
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
  cleanup();
});
