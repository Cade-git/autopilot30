/**
 * TikTok's public oEmbed answer: a caption and a name when TikTok includes them. Never the video. In December 2026 it
 * often leaves both out, so callers must cope with an empty caption.
 */
export async function tiktokCaption(videoUrl: string): Promise<{ caption: string; creator: string | null }> {
  try {
    const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(videoUrl)}`, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return { caption: "", creator: null };
    const json = (await res.json()) as { title?: unknown; description?: unknown; caption?: unknown; author_unique_id?: unknown; author_name?: unknown };
    const creator = [json.author_unique_id, json.author_name].find((v): v is string => typeof v === "string" && !!v);
    const caption = [json.title, json.description, json.caption]
      .filter((v): v is string => typeof v === "string" && !!v.trim())
      .map((v) => v.trim())
      .filter((v, i, all) => all.indexOf(v) === i)
      .join("\n\n")
      .slice(0, 4000);
    return { caption, creator: creator ?? null };
  } catch {
    return { caption: "", creator: null };
  }
}

const AMOUNT = /(?:\d+(?:[./]\d+)?|[¼½¾⅓⅔⅛])\s*(?:g|kg|oz|lbs?|ml|cups?|tbsp|tsp|tablespoons?|teaspoons?|cloves?|cans?|slices?|scoops?|large|medium|small)\b/gi;

/** Worth sending to the AI: at least two amounts. Keeps "best pasta ever #foodtok" from using up an import. */
export const looksLikeRecipe = (text: string) => (text.match(AMOUNT)?.length ?? 0) >= 2;
