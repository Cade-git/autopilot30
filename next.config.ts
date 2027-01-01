import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { writeShellList } from "./lib/shellFiles";

/** Commit SHA on Vercel, else deployment id, else a value written once per local build. */
function resolveBuildId(): string {
  const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID;
  if (fromVercel) {
    process.env.NEXT_PUBLIC_BUILD_ID = fromVercel;
    return fromVercel;
  }
  if (process.env.NEXT_PUBLIC_BUILD_ID) return process.env.NEXT_PUBLIC_BUILD_ID;

  // Keep the stamp outside .next so cleanDistDir cannot mint a second id mid-build.
  const stamp = path.join(process.cwd(), "node_modules", ".cache", "easy-lean-build-id");
  try {
    const existing = fs.readFileSync(stamp, "utf8").trim();
    if (existing) {
      process.env.NEXT_PUBLIC_BUILD_ID = existing;
      return existing;
    }
  } catch {
    // First config load for this install.
  }
  const generated = randomUUID();
  process.env.NEXT_PUBLIC_BUILD_ID = generated;
  try {
    fs.mkdirSync(path.dirname(stamp), { recursive: true });
    fs.writeFileSync(stamp, generated);
  } catch {
    // Read-only disk: this process still shares the generated value.
  }
  return generated;
}

const BUILD_ID = resolveBuildId();
/** Names one deployment, for public/sw.js. */
const RELEASE = process.env.VERCEL_DEPLOYMENT_ID || BUILD_ID;

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Lets Sentry turn a place in the built files into a place in ours. The code is public anyway, and visitors never load these.
  productionBrowserSourceMaps: process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true" && !!process.env.SENTRY_DSN,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
    // Always written into the code, also when it isn't set: only then does the build leave out what it switches off. A part
    // that is still named in a script would be saved on every phone, see lib/shellFiles.ts.
    NEXT_PUBLIC_INSIGHTS_ENABLED: process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true" ? "true" : "false",
  },
  compiler: { runAfterProductionCompile: async ({ distDir }) => writeShellList(distDir, RELEASE) },
  // The old address for buyers on a new device. The sales page still links to it.
  redirects: async () => [{ source: "/restore", destination: "/account", permanent: false }],
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    // Tells public/sw.js which release a saved app page is from.
    { source: "/:page(today|meals|groceries|progress|settings)", headers: [{ key: "X-Release", value: RELEASE }] },
    // Meal photos only, never the /meals page. A changed photo shows up within a week.
    {
      source: "/meals/:file(.+\\.webp)",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }],
    },
    // Sites that show a shared link load this picture from their own pages.
    { source: "/opengraph-image.png", headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
    // Pages get their policy from proxy.ts. These are only ever files, so nothing may run in them.
    ...["/_next/static/:path*", "/_next/image", "/meals/:file(.+\\.webp)", "/icons/:file(.+\\.png)"].map((source) => ({
      source,
      headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }],
    })),
  ],
};

export default nextConfig;
