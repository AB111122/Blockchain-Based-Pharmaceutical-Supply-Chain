import fs from "fs";
import path from "path";

/**
 * Syncs compiled ABIs into shared/abis.json so both frontend and backend share one source of truth
 * alongside shared/typechain-types and shared/deployments.json.
 */
function main() {
  const root = path.resolve(__dirname, "..");
  const contracts = ["RoleRegistry", "DrugRegistry", "BatchManager", "ColdChainMonitor"];
  const abis: Record<string, unknown[]> = {};

  for (const name of contracts) {
    const artifactPath = path.join(root, "artifacts", "contracts", `${name}.sol`, `${name}.json`);
    if (!fs.existsSync(artifactPath)) {
      throw new Error(`Missing artifact for ${name} at ${artifactPath}. Run hardhat compile first.`);
    }
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    abis[name] = artifact.abi;
  }

  const sharedDir = path.join(root, "shared");
  fs.mkdirSync(sharedDir, { recursive: true });
  fs.writeFileSync(path.join(sharedDir, "abis.json"), JSON.stringify(abis, null, 2));
  console.log(`Synced ABIs for ${contracts.join(", ")} -> shared/abis.json`);
}

main();
