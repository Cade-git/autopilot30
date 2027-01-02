import { ExternalLink } from "lucide-react";

/** Where an imported recipe came from. The link has already been checked: https only, and nothing hidden in it. */
export function RecipeCredit({ sourceUrl, creatorHandle, siteName }: { sourceUrl?: string; creatorHandle?: string; siteName?: string }) {
  const from = creatorHandle || siteName;
  if (!sourceUrl && !from) return null;
  const text = `Recipe from ${from ?? "this link"}`;
  if (!sourceUrl) return <p className="text-sm text-muted">{text}</p>;
  return (
    <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-1.5 text-sm font-semibold text-link">
      <span className="truncate">{text}</span>
      <ExternalLink size={14} className="shrink-0" aria-hidden />
    </a>
  );
}
