/**
 * Where the phone's share menu posts to. public/sw.js answers it on the device and keeps the file there. This runs only
 * when the service worker is missing: it opens the import screen without the file, and reads nothing that was sent.
 */
export function POST() {
  return new Response(null, { status: 303, headers: { Location: "/meals/import?shared=missed", "Cache-Control": "no-store" } });
}

export function GET() {
  return new Response(null, { status: 303, headers: { Location: "/meals/import" } });
}
