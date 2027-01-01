import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { shellFiles, writeShellList } from "@/lib/shellFiles";

const PAGES = ["today", "meals", "groceries", "progress", "settings"];
let dist: string;
const put = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(dist, file)), { recursive: true });
  writeFileSync(path.join(dist, file), text);
};
const chunk = (name: string, loads: string[] = []) => put(`static/chunks/${name}`, `x(${JSON.stringify(loads.map((file) => `static/chunks/${file}`))})`);

beforeEach(() => {
  dist = mkdtempSync(path.join(tmpdir(), "shell-"));
  put("build-manifest.json", JSON.stringify({ rootMainFiles: ["static/chunks/react.js"] }));
  for (const page of PAGES) {
    const manifest = { entryJSFiles: { layout: ["static/chunks/layout.js"], page: [`static/chunks/${page}.js`] }, entryCSSFiles: { layout: [{ path: "static/chunks/app.css", inlined: false }] } };
    put(`server/app/${page}/page_client-reference-manifest.js`, `globalThis.__RSC_MANIFEST=globalThis.__RSC_MANIFEST||{};globalThis.__RSC_MANIFEST["/${page}/page"]=${JSON.stringify(manifest)}`);
    chunk(`${page}.js`, page === "today" ? ["sheet.js"] : []);
  }
  for (const file of ["react.js", "app.css"]) chunk(file);
  chunk("layout.js", ["not-built.js"]);
  chunk("sheet.js", ["chart.js", "sheet.css", "sheet.js"]); // a part that loads another part, and names itself
  chunk("chart.js");
  chunk("sheet.css");
  chunk("film-only.js");
});
afterEach(() => rmSync(dist, { recursive: true, force: true }));

describe("the list of files the app pages need", () => {
  it("has what the manifests name and everything those files load later, and nothing else", () => {
    const names = ["react.js", "layout.js", "app.css", ...PAGES.map((page) => `${page}.js`), "sheet.js", "chart.js", "sheet.css"];
    expect(shellFiles(dist)).toEqual(names.map((name) => `/_next/static/chunks/${name}`).sort());
  });

  it("also finds them where Vercel puts them", () => {
    const names = shellFiles(dist);
    const move = (text: string) => text.replaceAll("static/chunks/", "static/immutable/chunks/");
    for (const file of ["build-manifest.json", ...PAGES.map((page) => `server/app/${page}/page_client-reference-manifest.js`)]) put(file, move(readFileSync(path.join(dist, file), "utf8")));
    for (const file of readdirSync(path.join(dist, "static/chunks"))) put(`static/immutable/chunks/${file}`, move(readFileSync(path.join(dist, "static/chunks", file), "utf8")));
    rmSync(path.join(dist, "static/chunks"), { recursive: true });
    expect(shellFiles(dist)).toEqual(names.map(move));
  });

  it("stops the build when no script names a part that loads later", () => {
    chunk("today.js");
    expect(() => shellFiles(dist)).toThrow("load later");
  });

  it("is written next to the files, under its release", () => {
    writeShellList(dist, "dpl_1");
    expect(JSON.parse(readFileSync(path.join(dist, "static/shell-dpl_1.json"), "utf8"))).toEqual(shellFiles(dist));
  });

  it("stops the build when a page's files can't be found, instead of leaving them out", () => {
    put("server/app/today/page_client-reference-manifest.js", "globalThis.other = {}");
    expect(() => shellFiles(dist)).toThrow("No client manifest");
    put("server/app/today/page_client-reference-manifest.js", 'globalThis.__RSC_MANIFEST = { "/today/page": {} }');
    expect(() => shellFiles(dist)).toThrow("/today");
  });
});
