import { Soup, Utensils } from "lucide-react";
import { APP_NAME, SITE_URL } from "@/lib/config";
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from "@/lib/shareCard";
import type { WeekDinner, WeekDinners } from "@/lib/weekDinners";
import { ACCENT, FRAUNCES_DISPLAY, FRAUNCES_HEADLINE, INK, LINE, MUTED, PAGE, PALE, SANS, SURFACE } from "./cardLook";

const SIDE = 72;
const GAP = 24;
const RADIUS = 36;
/** Every layer of a tile is in the same grid cell. WebKit misplaces positioned elements when it turns HTML into a picture. */
const LAYER = { gridArea: "1 / 1" } as const;
/** How far the shade fades out above the words. Any further and it greys the day on a tile with two lines. */
const FADE = 140;
/**
 * Dark enough behind the words on the brightest photo. Above them it fades on a curve that is flat at both ends: a
 * straight fade stops so suddenly that its upper edge shows as a line across the photo.
 */
const SCRIM = `linear-gradient(to top, rgba(0,0,0,0.74) 0, ${[0.58, 0.55, 0.46, 0.34, 0.21, 0.1, 0.025, 0].map((dark, i) => `rgba(0,0,0,${dark}) calc(100% - ${FADE - i * 20}px)`).join(", ")})`;

function Tile({ dinner, wide }: { dinner: WeekDinner; wide: boolean }) {
  const photo = dinner.imageSrc;
  const Icon = dinner.out ? Utensils : Soup;
  const size = (wide ? 46 : 34) - (dinner.name.length > 36 ? 6 : 0);
  return (
    <li
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "minmax(0, 1fr)",
        ...(wide && { gridColumn: "1 / -1" }),
        minHeight: 0,
        borderRadius: RADIUS,
        background: PALE,
        overflow: "hidden",
      }}
    >
      {photo ? (
        <img src={photo} alt="" decoding="async" style={{ ...LAYER, display: "block", width: "100%", height: "100%", minHeight: 0, borderRadius: RADIUS, objectFit: "cover" }} />
      ) : (
        <span aria-hidden style={{ ...LAYER, alignSelf: "center", justifySelf: "center" }}>
          <Icon size={wide ? 104 : 80} strokeWidth={1.5} color={ACCENT} style={{ display: "block" }} />
        </span>
      )}
      <span
        style={{
          ...LAYER,
          alignSelf: "start",
          justifySelf: "start",
          margin: 20,
          padding: "9px 20px 10px",
          borderRadius: 999,
          background: SURFACE,
          fontSize: 25,
          fontWeight: 600,
          letterSpacing: "-0.015em",
          lineHeight: 1.2,
          color: INK,
        }}
      >
        {dinner.weekday}
      </span>
      <div
        style={{
          ...LAYER,
          alignSelf: "end",
          minWidth: 0,
          padding: `${FADE}px ${wide ? 32 : 26}px ${wide ? 28 : 24}px`,
          borderRadius: `0 0 ${RADIUS}px ${RADIUS}px`,
          color: photo ? "#ffffff" : INK,
          ...(photo && { background: SCRIM }),
        }}
      >
        <p
          style={{
            margin: 0,
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: 2,
            overflow: "hidden",
            fontSize: size,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            lineHeight: 1.18,
          }}
        >
          {dinner.name}
        </p>
      </div>
    </li>
  );
}

/**
 * The 1080×1920 picture of a week's dinners: photos, dish names and days, and nothing about the person. With an odd
 * number of dinners the first one takes the whole width, so no tile is ever empty.
 */
export function WeekDinnersCard({ data }: { data: WeekDinners }) {
  const count = data.dinners.length;
  const columns = count > 2 ? 2 : 1;
  const wideFirst = columns === 2 && count % 2 === 1;
  const rows = columns === 1 ? count : Math.ceil(count / 2);
  return (
    <article
      data-share-card=""
      style={{
        boxSizing: "border-box",
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        padding: `72px ${SIDE}px 64px`,
        display: "flex",
        flexDirection: "column",
        background: PAGE,
        color: INK,
        fontFamily: SANS,
        overflow: "hidden",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {data.logoSrc && <img src={data.logoSrc} alt="" width={64} height={64} style={{ width: 64, height: 64, borderRadius: 16, display: "block", flexShrink: 0 }} />}
        <p style={{ margin: 0, ...FRAUNCES_DISPLAY, fontSize: 40, letterSpacing: "-0.04em", lineHeight: 1 }}>{APP_NAME}</p>
      </header>
      {/* Not a heading: the picture is also shown inside a sheet that has its own title. */}
      <div style={{ margin: "44px 0 0", ...FRAUNCES_HEADLINE, fontSize: 88, letterSpacing: "-0.015em", lineHeight: 1.04 }}>This week&apos;s dinners</div>
      <p style={{ margin: "18px 0 0", fontSize: 32, fontWeight: 500, color: MUTED, letterSpacing: "-0.015em", lineHeight: 1.3 }}>Picked for me by {APP_NAME}.</p>
      <ul
        style={{
          listStyle: "none",
          flex: 1,
          minHeight: 0,
          margin: "40px 0 0",
          padding: 0,
          display: "grid",
          gap: GAP,
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gridTemplateRows: wideFirst ? `minmax(0, 1.35fr)${rows > 1 ? ` repeat(${rows - 1}, minmax(0, 1fr))` : ""}` : `repeat(${Math.max(1, rows)}, minmax(0, 1fr))`,
        }}
      >
        {data.dinners.map((dinner, i) => <Tile key={dinner.weekday} dinner={dinner} wide={columns === 1 || (wideFirst && i === 0)} />)}
      </ul>
      <footer style={{ marginTop: 36 }}>
        <div style={{ height: 1, background: LINE }} />
        <p style={{ margin: "24px 0 0", fontSize: 26, fontWeight: 600, color: ACCENT, letterSpacing: "-0.015em", lineHeight: 1.2 }}>{SITE_URL.replace(/^https?:\/\//, "")}</p>
      </footer>
    </article>
  );
}
