import fs from "fs";
import path from "path";
import crypto from "crypto";
import { config } from "../config";

export interface IpfsUploadResult {
  cid: string;
  mode: "pinata" | "dev-local";
  url: string;
  filename: string;
  size: number;
  sha256: string;
}

export function isPinataConfigured(): boolean {
  return config.pinataJwt.length > 0;
}

export function getIpfsStatus() {
  const pinata = isPinataConfigured();
  return {
    mode: pinata ? ("pinata" as const) : ("dev-local" as const),
    isDevMode: !pinata,
    label: pinata
      ? "Pinata IPFS Production Gateway"
      : "DEV MODE — Local Content-Hash Store (PINATA_JWT not configured)",
    gatewayBase: pinata ? config.pinataGateway : `/api/ipfs`,
  };
}

function ensureLocalStore() {
  fs.mkdirSync(config.localIpfsDir, { recursive: true });
}

export async function uploadBufferToIpfs(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<IpfsUploadResult> {
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  if (isPinataConfigured()) {
    const form = new FormData();
    const blob = new Blob([buffer], { type: mimeType || "application/octet-stream" });
    form.append("file", blob, filename);
    form.append("pinataMetadata", JSON.stringify({ name: filename }));

    const response = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.pinataJwt}`,
      },
      body: form,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Pinata upload failed (${response.status}): ${text}`);
    }

    const json = (await response.json()) as { IpfsHash: string };
    return {
      cid: json.IpfsHash,
      mode: "pinata",
      url: `${config.pinataGateway}/${json.IpfsHash}`,
      filename,
      size: buffer.length,
      sha256,
    };
  }

  // DEV MODE local content-addressed store
  ensureLocalStore();
  const cid = `bafydev${sha256.slice(0, 44)}`;
  const filePath = path.join(config.localIpfsDir, cid);
  const metaPath = path.join(config.localIpfsDir, `${cid}.meta.json`);

  fs.writeFileSync(filePath, buffer);
  fs.writeFileSync(
    metaPath,
    JSON.stringify(
      {
        cid,
        filename,
        mimeType: mimeType || "application/octet-stream",
        size: buffer.length,
        sha256,
        uploadedAt: new Date().toISOString(),
        mode: "dev-local",
      },
      null,
      2,
    ),
  );

  return {
    cid,
    mode: "dev-local",
    url: `/api/ipfs/${cid}`,
    filename,
    size: buffer.length,
    sha256,
  };
}

export function readLocalIpfsObject(cid: string): {
  buffer: Buffer;
  mimeType: string;
  filename: string;
} | null {
  const safeCid = path.basename(cid);
  const filePath = path.join(config.localIpfsDir, safeCid);
  const metaPath = path.join(config.localIpfsDir, `${safeCid}.meta.json`);

  if (fs.existsSync(filePath)) {
    let mimeType = "application/octet-stream";
    let filename = safeCid;
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      mimeType = meta.mimeType || mimeType;
      filename = meta.filename || filename;
    }
    return { buffer: fs.readFileSync(filePath), mimeType, filename };
  }

  // Provide deterministic CoA JSON preview for seeded DEV MODE CIDs so seeded batches have downloadable docs
  if (safeCid.startsWith("bafydevcert")) {
    const coa = {
      certificateId: safeCid,
      documentType: "Certificate of Analysis (GMP Quality Release)",
      issuer: "NovaBio Pharma Labs — QA Division",
      standard: "USP / EP / WHO-GMP Compliant",
      storageMode: "DEV MODE Local Content-Hash Store",
      tests: [
        { parameter: "Assay Purity", specification: "98.0% – 102.0%", result: "99.6%", status: "PASS" },
        { parameter: "Microbial Limits", specification: "USP <61>/<62> Absent", result: "Conforms", status: "PASS" },
        { parameter: "Endotoxin", specification: "< 0.25 EU/mL", result: "0.04 EU/mL", status: "PASS" },
        { parameter: "Container Closure Integrity", specification: "Zero Leakage", result: "Conforms", status: "PASS" },
      ],
      signedAt: new Date().toISOString(),
    };
    return {
      buffer: Buffer.from(JSON.stringify(coa, null, 2), "utf8"),
      mimeType: "application/json",
      filename: `${safeCid}.coa.json`,
    };
  }

  return null;
}
