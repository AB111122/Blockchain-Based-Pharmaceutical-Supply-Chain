import { AbiCoder, concat, keccak256 } from "ethers";

const abiCoder = AbiCoder.defaultAbiCoder();

/**
 * Computes the exact unit leaf matching BatchManager.computeUnitLeaf(batchId, serial).
 * Double-hashed to prevent second-preimage attacks, matching OpenZeppelin MerkleProof conventions.
 */
export function computeUnitLeaf(batchId: number | bigint, serial: string): string {
  const inner = keccak256(abiCoder.encode(["uint256", "string"], [BigInt(batchId), serial]));
  return keccak256(concat([inner]));
}

function hashPair(a: string, b: string): string {
  return a.toLowerCase() <= b.toLowerCase() ? keccak256(concat([a, b])) : keccak256(concat([b, a]));
}

export interface UnitMerkleTree {
  root: string;
  serials: string[];
  leaves: string[];
  getProof: (serial: string) => string[];
  verify: (serial: string, proof: string[]) => boolean;
}

/**
 * Deterministic sorted-pair Merkle tree compatible with OpenZeppelin v5 MerkleProof.verify.
 */
export function buildUnitMerkleTree(batchId: number | bigint, serials: string[]): UnitMerkleTree {
  if (serials.length === 0) {
    throw new Error("Cannot build Merkle tree with zero unit serials");
  }

  const leaves = serials.map((s) => computeUnitLeaf(batchId, s));
  const layers: string[][] = [leaves];

  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1];
    const next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      if (i + 1 < prev.length) {
        next.push(hashPair(prev[i], prev[i + 1]));
      } else {
        // Carry odd node up directly (OpenZeppelin StandardMerkleTree / standard binary tree convention)
        next.push(prev[i]);
      }
    }
    layers.push(next);
  }

  const root = layers[layers.length - 1][0];

  const getProof = (serial: string): string[] => {
    const leaf = computeUnitLeaf(batchId, serial);
    let idx = leaves.indexOf(leaf);
    if (idx === -1) {
      throw new Error(`Serial "${serial}" not found in Merkle tree`);
    }
    const proof: string[] = [];
    for (let layerIdx = 0; layerIdx < layers.length - 1; layerIdx++) {
      const layer = layers[layerIdx];
      const pairIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
      if (pairIdx < layer.length) {
        proof.push(layer[pairIdx]);
      }
      idx = Math.floor(idx / 2);
    }
    return proof;
  };

  const verify = (serial: string, proof: string[]): boolean => {
    let computed = computeUnitLeaf(batchId, serial);
    for (const sibling of proof) {
      computed = hashPair(computed, sibling);
    }
    return computed.toLowerCase() === root.toLowerCase();
  };

  return { root, serials, leaves, getProof, verify };
}

/**
 * Generates deterministic human-readable unit serial numbers for a batch.
 */
export function generateUnitSerials(batchId: number | bigint, quantity: number, prefix = "PHC"): string[] {
  const paddedBatch = String(batchId).padStart(4, "0");
  return Array.from({ length: quantity }, (_, i) => {
    const unitNum = String(i + 1).padStart(5, "0");
    return `${prefix}-B${paddedBatch}-U${unitNum}`;
  });
}
