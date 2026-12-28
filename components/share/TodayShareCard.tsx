import { APP_NAME } from "@/lib/config";
import { SHARE_CARD_HEADLINE, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type TodayShareData } from "@/lib/shareCard";
import { SLOT_LABEL } from "@/lib/plan";

const PAGE = "#F5F5F7";
const SURFACE = "#FFFFFF";
const INK = "#1D1D1F";
const MUTED = "#606066";
const LINE = "#DEDEE3";
const ACTION = "#006BE0";
const PALE = "#E6F1FF";

/**
 * Presentational 1080×1920 story card. Share/export logic lives in lib/shareCard.ts
 * so this file can be restyled without touching that module.
 */
export function TodayShareCard({ data }: { data: TodayShareData }) {
  return (
    <article
      data-today-share-card=""
      style={{
        boxSizing: "border-box",
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        padding: "72px 64px 64px",
        display: "flex",
        flexDirection: "column",
        background: PAGE,
        color: INK,
        fontFamily: "var(--font-dm), Arial, sans-serif",
        overflow: "hidden",
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <img
          src="/icons/icon-192.png"
          alt=""
          width={72}
          height={72}
          style={{ width: 72, height: 72, borderRadius: 18, display: "block" }}
        />
        <p
          style={{
            margin: 0,
            fontFamily: "var(--font-fraunces), Georgia, serif",
            fontSize: 48,
            fontWeight: 500,
            letterSpacing: "-0.04em",
          }}
        >
          {APP_NAME}
        </p>
      </header>

      <p style={{ margin: "48px 0 0", fontSize: 28, fontWeight: 600, color: MUTED, letterSpacing: "0.04em", textTransform: "uppercase" }}>
        Today&apos;s plan
      </p>
      <h1
        style={{
          margin: "8px 0 0",
          fontFamily: "var(--font-fraunces), Georgia, serif",
          fontSize: 84,
          fontWeight: 500,
          letterSpacing: "-0.04em",
          lineHeight: 1.05,
        }}
      >
        Day {data.dayNumber}
      </h1>

      <ul style={{ listStyle: "none", margin: "40px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 20, flex: 1 }}>
        {data.meals.map((meal) => (
          <li
            key={meal.slot}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              background: SURFACE,
              border: `1px solid ${LINE}`,
              borderRadius: 28,
              padding: 16,
              minHeight: 132,
            }}
          >
            {meal.imageSrc ? (
              <img
                src={meal.imageSrc}
                alt=""
                width={112}
                height={112}
                style={{ width: 112, height: 112, borderRadius: 20, objectFit: "cover", display: "block", flexShrink: 0 }}
              />
            ) : (
              <span
                aria-hidden
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: 20,
                  background: PALE,
                  flexShrink: 0,
                }}
              />
            )}
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 22, fontWeight: 600, color: MUTED }}>{SLOT_LABEL[meal.slot]}</span>
              <span
                style={{
                  display: "block",
                  marginTop: 6,
                  fontSize: 32,
                  fontWeight: 600,
                  lineHeight: 1.2,
                  overflow: "hidden",
                }}
              >
                {meal.name}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <div style={{ display: "flex", gap: 16, marginTop: 36 }}>
        <span
          style={{
            flex: 1,
            background: PALE,
            color: ACTION,
            borderRadius: 999,
            padding: "22px 28px",
            fontSize: 28,
            fontWeight: 700,
            textAlign: "center",
          }}
        >
          Protein {data.proteinG} g+
        </span>
        <span
          style={{
            flex: 1,
            background: SURFACE,
            color: INK,
            border: `1px solid ${LINE}`,
            borderRadius: 999,
            padding: "22px 28px",
            fontSize: 28,
            fontWeight: 700,
            textAlign: "center",
          }}
        >
          Steps {data.steps.toLocaleString("en-US")}
        </span>
      </div>

      <p
        style={{
          margin: "40px 0 0",
          fontFamily: "var(--font-fraunces), Georgia, serif",
          fontSize: 44,
          fontWeight: 500,
          letterSpacing: "-0.03em",
          lineHeight: 1.2,
        }}
      >
        {SHARE_CARD_HEADLINE}
      </p>
      <p style={{ margin: "20px 0 0", fontSize: 26, color: MUTED, wordBreak: "break-all" }}>{data.refUrl}</p>
    </article>
  );
}
