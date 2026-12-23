import path from "path";
import Module from "module";

// Ensure sibling ../shared/* modules (e.g. TypeChain factories and merkle.ts) can resolve
// packages like `ethers` from `backend/node_modules` on Vercel Services, where root
// `node_modules` is not installed.
const candidatePaths = [
  path.resolve(__dirname, "..", "node_modules"),
  path.resolve(__dirname, "..", "..", "node_modules"),
  path.resolve(__dirname, "..", "..", "..", "node_modules"),
];

const existing = process.env.NODE_PATH
  ? process.env.NODE_PATH.split(path.delimiter).filter(Boolean)
  : [];

let changed = false;
for (const dir of candidatePaths) {
  if (!existing.includes(dir)) {
    existing.push(dir);
    changed = true;
  }
}

if (changed) {
  process.env.NODE_PATH = existing.join(path.delimiter);
  (Module as unknown as { _initPaths: () => void })._initPaths();
}
