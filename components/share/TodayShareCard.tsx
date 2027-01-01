import { Beef, Footprints, Utensils } from "lucide-react";
import { SLOT_ICON } from "@/components/meals/Dish";
import { APP_NAME } from "@/lib/config";
import { SHARE_CARD_HEADLINE, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type TodayShareData, type TodayShareMeal } from "@/lib/shareCard";
import { SLOT_LABEL } from "@/lib/plan";
import { ACCENT, FRAUNCES_DISPLAY, FRAUNCES_HEADLINE, INK, LINE, MUTED, PAGE, PALE, SANS, SURFACE } from "./cardLook";

const SIDE = 88;

function displayRefUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "");
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/** The same icons as on the picture of the week's dinners. */
function MealIcon({ meal }: { meal: TodayShareMeal }) {
  const Icon = meal.out ? Utensils : SLOT_ICON[meal.slot];
  return <Icon size={72} strokeWidth={1.5} color={ACCENT} style={{ display: "block" }} />;
}

/**
 * Presentational 1080×1920 story card. Share/export logic lives in lib/shareCard.ts
 * so this file can be restyled without touching that module.
 */
export function TodayShareCard({ data }: { data: TodayShareData }) {
  const mealCount = data.meals.length;
  const photo = mealCount >= 4 ? 148 : 164;

  return (
    <article
      data-share-card=""
      style={{
        boxSizing: "border-box",
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        padding: `80px ${SIDE}px 72px`,
        display: "flex",
        flexDirection: "column",
        background: PAGE,
        color: INK,
        fontFamily: SANS,
        overflow: "hidden",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, minWidth: 0 }}>
          <img
            src="/icons/icon-192.png"
            alt=""
            width={64}
            height={64}
            style={{ width: 64, height: 64, borderRadius: 16, display: "block", flexShrink: 0 }}
          />
          <p
            style={{
              margin: 0,
              ...FRAUNCES_DISPLAY,
              fontSize: 40,
              letterSpacing: "-0.04em",
              lineHeight: 1,
            }}
          >
            {APP_NAME}
          </p>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <p style={{ margin: 0, fontSize: 22, fontWeight: 500, color: MUTED, letterSpacing: "-0.01em" }}>Today&apos;s plan</p>
          {data.dayNumber != null && (
            <p style={{ margin: "6px 0 0", fontSize: 22, fontWeight: 500, color: MUTED, letterSpacing: "-0.01em" }}>
              Day {data.dayNumber}
            </p>
          )}
        </div>
      </header>

      {/* Not a heading: the picture is also shown inside a sheet that has its own title. */}
      <div
        style={{
          margin: "56px 0 0",
          ...FRAUNCES_HEADLINE,
          fontSize: 108,
          letterSpacing: "-0.01em",
          lineHeight: 1.04,
        }}
      >
        {SHARE_CARD_HEADLINE}
      </div>
      <p style={{ margin: "22px 0 0", fontSize: 32, fontWeight: 500, color: MUTED, letterSpacing: "-0.015em", lineHeight: 1.3 }}>
        My app picked every meal for me.
      </p>

      <div aria-hidden style={{ flex: 1, minHeight: 24 }} />

      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}
      >
        {data.meals.map((meal) => (
          <li
            key={meal.slot}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 28,
              background: SURFACE,
              border: `1px solid ${LINE}`,
              borderRadius: 40,
              padding: 22,
              minHeight: photo + 44,
              boxSizing: "border-box",
            }}
          >
            {meal.imageSrc ? (
              <img
                src={meal.imageSrc}
                alt={meal.name}
                width={photo}
                height={photo}
                decoding="async"
                style={{
                  width: photo,
                  height: photo,
                  borderRadius: 28,
                  objectFit: "cover",
                  display: "block",
                  flexShrink: 0,
                }}
              />
            ) : (
              <span
                aria-hidden
                style={{
                  width: photo,
                  height: photo,
                  borderRadius: 28,
                  background: PALE,
                  flexShrink: 0,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <MealIcon meal={meal} />
              </span>
            )}
            <span style={{ minWidth: 0, flex: 1 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 18,
                  fontWeight: 600,
                  color: MUTED,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                }}
              >
                {SLOT_LABEL[meal.slot]}
              </span>
              <span
                style={{
                  display: "-webkit-box",
                  marginTop: 8,
                  fontSize: 44,
                  fontWeight: 600,
                  lineHeight: 1.15,
                  letterSpacing: "-0.03em",
                  color: INK,
                  overflow: "hidden",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                }}
              >
                {meal.name}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <div aria-hidden style={{ flex: 1, minHeight: 24 }} />

      <div style={{ display: "flex", gap: 16 }}>
        <div
          style={{
            flex: 1,
            background: PALE,
            borderRadius: 32,
            padding: "28px 32px 26px",
            boxSizing: "border-box",
          }}
        >
          <Beef size={32} color={ACCENT} aria-hidden />
          <p
            style={{
              margin: "16px 0 0",
              fontSize: 56,
              fontWeight: 600,
              letterSpacing: "-0.04em",
              lineHeight: 1,
              color: INK,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {formatCount(data.proteinG)}
            <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em", marginLeft: 6 }}>g</span>
          </p>
          <p style={{ margin: "10px 0 0", fontSize: 22, fontWeight: 500, color: MUTED }}>Protein target</p>
        </div>
        <div
          style={{
            flex: 1,
            background: PALE,
            borderRadius: 32,
            padding: "28px 32px 26px",
            boxSizing: "border-box",
          }}
        >
          <Footprints size={32} color={ACCENT} aria-hidden />
          <p
            style={{
              margin: "16px 0 0",
              fontSize: 56,
              fontWeight: 600,
              letterSpacing: "-0.04em",
              lineHeight: 1,
              color: INK,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {formatCount(data.steps)}
          </p>
          <p style={{ margin: "10px 0 0", fontSize: 22, fontWeight: 500, color: MUTED }}>Daily steps</p>
        </div>
      </div>

      <footer style={{ marginTop: 28 }}>
        <div style={{ height: 1, background: LINE }} />
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 24, marginTop: 24 }}>
          <p
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 600,
              color: ACCENT,
              letterSpacing: "-0.015em",
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {displayRefUrl(data.refUrl)}
          </p>
          <p style={{ margin: 0, fontSize: 24, fontWeight: 500, color: MUTED, flexShrink: 0 }}>No gym required.</p>
        </div>
      </footer>
    </article>
  );
}
