import path from "path";
import fs from "fs";
import dotenv from "dotenv";

// Resolve repository root cleanly whether running via tsx (backend/src) or compiled JS (backend/dist/backend/src)
function resolveRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    if (
      fs.existsSync(path.join(dir, "hardhat.config.ts")) ||
      fs.existsSync(path.join(dir, "shared", "deployments.json"))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(startDir, "../..");
}

// Load root .env first, then optional backend/.env
const rootDir = resolveRepoRoot(__dirname);
dotenv.config({ path: path.join(rootDir, ".env") });
dotenv.config({ path: path.join(rootDir, "backend", ".env") });

export interface DeploymentManifest {
  network: string;
  chainId: number;
  deployedAt: string;
  deployBlock: number;
  contracts: {
    RoleRegistry: { address: string; abi: unknown[] };
    DrugRegistry: { address: string; abi: unknown[] };
    BatchManager: { address: string; abi: unknown[] };
    ColdChainMonitor: { address: string; abi: unknown[] };
  };
  demoAccounts: Record<string, { address: string; role: string; name: string } | null>;
  seededBatches: Record<string, { serials: string[]; merkleRoot: string }>;
}

export const config = {
  rootDir,
  port: Number(process.env.PORT || process.env.BACKEND_PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  rpcUrl: process.env.RPC_URL || "http://127.0.0.1:8545",
  chainId: Number(process.env.CHAIN_ID || 31337),
  pinataJwt: (process.env.PINATA_JWT || "").trim(),
  pinataGateway: process.env.PINATA_GATEWAY || "https://gateway.pinata.cloud/ipfs",
  explorerUrl: process.env.BLOCK_EXPLORER_URL || "",
  deploymentsPath: path.join(rootDir, "shared", "deployments.json"),
  localIpfsDir: process.env.VERCEL
    ? path.join("/tmp", "pharmachain-local-ipfs")
    : path.join(rootDir, "backend", "local-ipfs"),
};

export function loadDeployments(): DeploymentManifest | null {
  if (fs.existsSync(config.deploymentsPath)) {
    try {
      return JSON.parse(fs.readFileSync(config.deploymentsPath, "utf8")) as DeploymentManifest;
    } catch {
      return null;
    }
  }
  try {
    // Fallback for bundled serverless runtimes (e.g., Vercel) so file tracers include shared/deployments.json
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("../../shared/deployments.json") as DeploymentManifest;
  } catch {
    return null;
  }
}
