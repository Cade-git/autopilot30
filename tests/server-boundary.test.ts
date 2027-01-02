import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const isFile = (file: string) => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
const nameOf = (file: string) => path.relative(root, file).replaceAll("\\", "/");

/** The file of ours an import means, or null for a package. */
function fileFor(from: string, name: string): string | null {
  if (!name.startsWith("@/") && !name.startsWith(".")) return null;
  const base = name.startsWith("@/") ? path.join(root, name.slice(2)) : path.resolve(path.dirname(from), name);
  const found = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((end) => path.normalize(base + end)).find(isFile);
  if (!found) throw new Error(`${nameOf(from)} imports ${name}, which was not found`);
  return found;
}

/** What is left to load once the types are gone, which is what the browser would get. */
function importsOf(file: string, source = readFileSync(file, "utf8")): string[] {
  if (!/\.tsx?$/.test(file)) return [];
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.Preserve },
  });
  return ts.preProcessFile(outputText, true, true).importedFiles.map((found) => found.fileName);
}

const isClient = (file: string) => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\s*)*["']use client["']/.test(readFileSync(file, "utf8"));
const clientFiles = ["app", "components", "lib"]
  .flatMap((dir) => readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => path.join(root, dir, file)))
  .filter((file) => /\.tsx?$/.test(file) && isClient(file));

/** The files that lead from a screen to server code, or null when none do. */
function wayToServer(start: string, seen: Set<string>): string[] | null {
  const queue = [[start]];
  for (let trail = queue.shift(); trail; trail = queue.shift()) {
    const file = trail.at(-1)!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (/^lib\/server\/.*\.tsx?$/.test(nameOf(file))) return trail.map(nameOf);
    for (const name of importsOf(file)) {
      const next = fileFor(file, name);
      if (next) queue.push([...trail, next]);
    }
  }
  return null;
}

describe("server code stays on the server", () => {
  it("is never loaded by anything the browser runs", () => {
    expect(clientFiles.length).toBeGreaterThan(100);
    // One set for all: a file that was already followed leads nowhere new.
    const seen = new Set<string>();
    const leaks = clientFiles.map((file) => wayToServer(file, seen)).filter((trail) => trail !== null);
    expect(leaks.map((trail) => trail.join(" -> "))).toEqual([]);
    // The walk really went past the first step.
    expect([...seen].map(nameOf)).toEqual(expect.arrayContaining(["lib/sync.ts", "lib/data/library.ts"]));
  });

  it("would notice an import, an async import or a re-export, and ignores types", () => {
    const from = path.join(root, "components/Example.tsx");
    const server = "@/lib/server/account";
    const found = (source: string) => importsOf(from, source).filter((name) => fileFor(from, name)?.includes("server"));
    expect(found(`import { currentUser } from "${server}"; currentUser();`)).toEqual([server]);
    expect(found(`import "${server}";`)).toEqual([server]);
    expect(found(`const load = () => import("${server}"); load();`)).toEqual([server]);
    expect(found(`export { currentUser } from "${server}";`)).toEqual([server]);
    expect(found(`import type { Account } from "${server}"; export const who = (a: Account) => a;`)).toEqual([]);
    expect(found(`import { type Account } from "${server}"; export const who = (a: Account) => a;`)).toEqual([]);
    expect(wayToServer(path.join(root, "app/api/plan/route.ts"), new Set())?.at(-1)).toMatch(/^lib\/server\//);
  });
});
