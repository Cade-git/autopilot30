import { notFound } from "next/navigation";
import { ReviewPreviewClient } from "./ReviewPreviewClient";

export const metadata = { title: "Review prompt preview", robots: { index: false, follow: false } };

/** QA-only harness. Never linked from the product, and absent from production. */
export default async function ReviewPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const raw = Array.isArray(params.day) ? params.day[0] : params.day;
  const parsed = raw ? Number(raw) : NaN;
  const appDay = Number.isFinite(parsed) ? parsed : undefined;
  return <ReviewPreviewClient appDay={appDay} />;
}
