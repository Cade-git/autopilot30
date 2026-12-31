import { Card } from "@/components/ui/Card";
import type { ProgressTile } from "@/components/progress/pace";

/**
 * The numbers under the top card. On a phone they are the rows of one card, each a label and its number, however many
 * there are: one, two or three read the same way. From tablet width up each number has a tile of its own.
 */
export function ProgressTiles({ tiles }: { tiles: ProgressTile[] }) {
  if (!tiles.length) return null;
  const alone = tiles.length === 1;
  return (
    <>
      <Card className="!py-1 sm:hidden">
        <dl className="divide-y divide-line/70">
          {tiles.map((t) => (
            <div key={t.label} className="flex min-h-12 items-center justify-between gap-3 py-2">
              <dt className="text-sm text-muted">{t.label}</dt>
              <dd className={`whitespace-nowrap text-xl font-bold tracking-tight tabular-nums ${t.good ? "text-action" : ""}`}>{t.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className={`hidden gap-3 sm:grid lg:gap-4 ${tiles.length === 3 ? "grid-cols-3" : tiles.length === 2 ? "grid-cols-2" : ""}`}>
        {tiles.map((t) => (
          <Card key={t.label} className={alone ? "flex items-center gap-4" : ""}>
            <p className="text-sm text-muted">{t.label}</p>
            <p className={`whitespace-nowrap text-2xl font-bold tracking-tight tabular-nums ${alone ? "" : "mt-1"} ${t.good ? "text-action" : ""}`}>{t.value}</p>
          </Card>
        ))}
      </div>
    </>
  );
}
