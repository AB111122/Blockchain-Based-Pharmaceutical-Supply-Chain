import fs from "fs";
import path from "path";
import { ethers } from "hardhat";
import { ColdChainMonitor } from "../shared/typechain-types";

/**
 * Simulated IoT Cold-Chain Sensor script that sends real on-chain readings to ColdChainMonitor.
 * Usage: BATCH_ID=1 TEMP_C=4.5 LOCATION="Interstate 80 Cold Truck" npx hardhat run scripts/iot-sensor.ts --network localhost
 */
async function main() {
  const root = path.resolve(__dirname, "..");
  const deployments = JSON.parse(
    fs.readFileSync(path.join(root, "shared", "deployments.json"), "utf8"),
  );

  const signers = await ethers.getSigners();
  const sensorSigner = signers[6] || signers[0];

  const monitor = (await ethers.getContractAt(
    "ColdChainMonitor",
    deployments.contracts.ColdChainMonitor.address,
    sensorSigner,
  )) as unknown as ColdChainMonitor;

  const batchId = BigInt(process.env.BATCH_ID || "2");
  const tempC = Number(process.env.TEMP_C || "21.4");
  const lat = Number(process.env.LAT || "40.7128");
  const lng = Number(process.env.LNG || "-74.0060");
  const location = process.env.LOCATION || "IoT Telemetry Checkpoint — Cold Truck #14";

  const latest = await ethers.provider.getBlock("latest");
  const ts = latest ? latest.timestamp : Math.floor(Date.now() / 1000);

  console.log(`📡 Sending real on-chain IoT reading from ${sensorSigner.address}...`);
  console.log(`   Batch #${batchId} | Temp: ${tempC}°C | Loc: ${location} (${lat}, ${lng})`);

  const tx = await monitor.logTemperature(
    batchId,
    Math.round(tempC * 10),
    Math.round(lat * 1e6),
    Math.round(lng * 1e6),
    location,
    ts,
  );
  const receipt = await tx.wait();
  console.log(`✅ Telemetry anchored on-chain in tx: ${receipt?.hash}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
