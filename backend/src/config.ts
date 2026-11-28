import path from "path";
import fs from "fs";
import dotenv from "dotenv";

// Load root .env first, then optional backend/.env
const rootDir = path.resolve(__dirname, "../..");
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
  port: Number(process.env.BACKEND_PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  rpcUrl: process.env.RPC_URL || "http://127.0.0.1:8545",
  chainId: Number(process.env.CHAIN_ID || 31337),
  pinataJwt: (process.env.PINATA_JWT || "").trim(),
  pinataGateway: process.env.PINATA_GATEWAY || "https://gateway.pinata.cloud/ipfs",
  explorerUrl: process.env.BLOCK_EXPLORER_URL || "",
  deploymentsPath: path.join(rootDir, "shared", "deployments.json"),
  localIpfsDir: path.join(rootDir, "backend", "local-ipfs"),
};

export function loadDeployments(): DeploymentManifest | null {
  if (!fs.existsSync(config.deploymentsPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(config.deploymentsPath, "utf8")) as DeploymentManifest;
  } catch {
    return null;
  }
}
