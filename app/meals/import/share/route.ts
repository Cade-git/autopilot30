import { recipeLinkIn } from "@/lib/recipeImport";

/**
 * Where the phone's share menu posts to. public/sw.js answers it on the device and keeps the file there. This runs only
 * when the service worker is missing: it opens the import screen without the file, and reads nothing that was sent.
 */
export function POST() {
  return new Response(null, { status: 303, headers: { Location: "/meals/import?shared=missed", "Cache-Control": "no-store" } });
}

/** Shares that arrive as a plain link. The import screen fills the link in and asks before reading it. */
export function GET(req: Request) {
  const sent = new URL(req.url).searchParams;
  const link = ["url", "text", "title"].map((name) => recipeLinkIn((sent.get(name) ?? "").slice(0, 4000))).find(Boolean);
  return new Response(null, { status: 303, headers: { Location: link ? `/meals/import?url=${encodeURIComponent(link)}` : "/meals/import", "Cache-Control": "no-store" } });
}
