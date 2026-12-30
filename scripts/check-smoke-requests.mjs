import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "e2e");
const allowed = new Set(["fixtures.ts", "guards.ts", "requestGuard.ts"]);
const banned = [
  /\bpage\.request\b/,
  /\bcontext\.request\b/,
  /\bplaywright\.request\b/,
  /\brequest\.newContext\b/,
];

const hits = [];
for (const name of readdirSync(root)) {
  if (!name.endsWith(".spec.ts") || allowed.has(name)) continue;
  const text = readFileSync(path.join(root, name), "utf8");
  for (const pattern of banned) {
    if (pattern.test(text)) hits.push(`${name} matches ${pattern}`);
  }
}

if (hits.length) {
  console.error("Smoke specs must use the guarded request fixture:\n" + hits.join("\n"));
  process.exit(1);
}
