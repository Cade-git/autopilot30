import fs from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";

/** The pages that open without a connection. Also in public/sw.js. */
const APP_PAGES = ["today", "meals", "groceries", "progress", "settings"];

type ClientManifest = { entryJSFiles?: Record<string, string[]>; entryCSSFiles?: Record<string, { path: string }[]> };

/** What Next wrote down for one page: a script that hangs the manifest on `globalThis`. */
function clientManifest(file: string): ClientManifest {
  const box: { __RSC_MANIFEST?: Record<string, ClientManifest> } = {};
  runInNewContext(fs.readFileSync(file, "utf8"), { globalThis: box, self: box });
  const manifest = Object.values(box.__RSC_MANIFEST ?? {})[0];
  if (!manifest) throw new Error(`No client manifest in ${file}`);
  return manifest;
}

/**
 * Every script and style the app pages can ask for, as addresses.
 *
 * It starts from the files the build manifests name for each page and follows what those load later, such as a sheet.
 * Next has a manifest for that second part too, but it leaves out whatever a client component loads from another client
 * component, which is most of it. The scripts name those files themselves, so they are read from there.
 */
export function shellFiles(distDir: string): string[] {
  const main = JSON.parse(fs.readFileSync(path.join(distDir, "build-manifest.json"), "utf8")) as { rootMainFiles: string[] };
  const files = new Set(main.rootMainFiles);
  for (const page of APP_PAGES) {
    const { entryJSFiles = {}, entryCSSFiles = {} } = clientManifest(path.join(distDir, "server", "app", page, "page_client-reference-manifest.js"));
    const named = [...Object.values(entryJSFiles).flat(), ...Object.values(entryCSSFiles).flatMap((list) => list.map((css) => css.path))];
    if (!named.length) throw new Error(`The build names no files for /${page}`);
    for (const file of named) files.add(file);
  }
  // A Set also visits what is added while it is being walked.
  for (const file of files) {
    if (!file.endsWith(".js")) continue;
    for (const part of fs.readFileSync(path.join(distDir, file), "utf8").match(/static\/chunks\/[\w.~()%@-]+\.(?:js|css)/g) ?? []) {
      if (fs.existsSync(path.join(distDir, part))) files.add(part);
    }
  }
  return [...files].map((file) => `/_next/${file}`).sort();
}

/**
 * Puts that list next to the files themselves, under the release it belongs to. The service worker saves everything on
 * it before it calls an app page ready to open offline. A build that can't make the list fails, so it is never missing.
 */
export function writeShellList(distDir: string, release: string): void {
  fs.writeFileSync(path.join(distDir, "static", `shell-${release}.json`), JSON.stringify(shellFiles(distDir)));
}
