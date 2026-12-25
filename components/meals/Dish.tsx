import { memo } from "react";
import type { ReactNode } from "react";
import type { Meal } from "@/lib/types";

/**
 * A top-down drawing of a meal, built from its ingredient list, so every meal gets a
 * matching picture with no image files. Swap for photos by replacing this component.
 */
type Shape = "grain" | "round" | "slab" | "leaf" | "cream" | "floret" | "disc" | "egg";
interface Look {
  shape: Shape;
  base: string;
  bits: string[];
}

const LOOKS: [RegExp, Look][] = [
  [/berries/i, { shape: "round", base: "#5B4B8A", bits: ["#3F3A7A", "#C2334D", "#6D5BB0"] }],
  [/yogurt|cottage|milk|mayo/i, { shape: "cream", base: "#FBF9F4", bits: ["#EFEAE0", "#FFFFFF"] }],
  [/granola|oats/i, { shape: "grain", base: "#D9B27C", bits: ["#B98A4E", "#EBCD9C", "#A6763C"] }],
  [/edamame/i, { shape: "round", base: "#8CC152", bits: ["#5FA03A", "#77B347"] }],
  [/tofu/i, { shape: "slab", base: "#F3E6C8", bits: ["#FBF4E2", "#DDC48F"] }],
  [/chia/i, { shape: "round", base: "#8C8579", bits: ["#4A463F", "#6E685E"] }],
  [/egg/i, { shape: "egg", base: "#FCEFC4", bits: ["#FFF9E6", "#F6B93B"] }],
  [/sausage/i, { shape: "disc", base: "#C97F55", bits: ["#A85F3A", "#D99A72"] }],
  [/meatball/i, { shape: "disc", base: "#8A4B32", bits: ["#6F3825", "#A45E42"] }],
  [/spinach|salad|slaw/i, { shape: "leaf", base: "#5E9A47", bits: ["#3F7D34", "#86BD62", "#A9D07F"] }],
  [/broccoli/i, { shape: "floret", base: "#4E8A3C", bits: ["#2F6B2A", "#6BA84F"] }],
  [/green beans|celery|cucumber|stir-fry|steam-in-bag/i, { shape: "slab", base: "#8DBF63", bits: ["#5F9E45", "#B8DB8F", "#F08A3C"] }],
  [/peas/i, { shape: "round", base: "#8CC152", bits: ["#5FA03A", "#F0923B", "#77B347"] }],
  [/rice/i, { shape: "grain", base: "#F4EDDC", bits: ["#FFFFFF", "#E2D8BF"] }],
  [/pasta/i, { shape: "slab", base: "#EBC877", bits: ["#F6DC9A", "#D9AE55"] }],
  [/tortilla|cracker/i, { shape: "disc", base: "#E6C48F", bits: ["#F2D9AE", "#CFA367"] }],
  [/chicken|turkey|jerky/i, { shape: "slab", base: "#D99C5F", bits: ["#EBB980", "#BE7B40"] }],
  [/salmon|shrimp|tuna/i, { shape: "slab", base: "#F2926D", bits: ["#F8B394", "#DE7450"] }],
  [/cheese|feta/i, { shape: "grain", base: "#F7C948", bits: ["#FFE08A", "#E9AE22"] }],
  [/black beans/i, { shape: "round", base: "#3B2A2E", bits: ["#241A1D", "#574046"] }],
  [/chickpea/i, { shape: "round", base: "#E4BE74", bits: ["#F1D598", "#CB9E4C"] }],
  [/tomato|salsa|marinara|apple/i, { shape: "round", base: "#D8432F", bits: ["#EE6A4E", "#B52E1F"] }],
  [/pepper/i, { shape: "slab", base: "#E8622C", bits: ["#F6B32E", "#CF3A22"] }],
  [/onion/i, { shape: "slab", base: "#C9A0C8", bits: ["#E6CDE5", "#A974A8"] }],
  [/carrot/i, { shape: "slab", base: "#F08A3C", bits: ["#F8AC6B", "#D96F20"] }],
  [/banana|pineapple/i, { shape: "disc", base: "#F6D65B", bits: ["#FCE99B", "#E6BE35"] }],
  [/lime/i, { shape: "disc", base: "#9CCB4A", bits: ["#C9E58E", "#78A92E"] }],
  [/protein/i, { shape: "cream", base: "#EAD9BF", bits: ["#F6EBD8", "#DCC5A2"] }],
];

/** Small deterministic generator: the same drawing on the server and in the browser. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const n = (v: number) => Math.round(v * 10) / 10;
const point = (angle: number, r: number) => [n(100 + Math.cos(angle) * r), n(100 + Math.sin(angle) * r)] as const;
const BOWL = 82;

function piece(shape: Shape, x: number, y: number, turn: number, fill: string, key: string): ReactNode {
  const t = `rotate(${n(turn * 360)} ${x} ${y})`;
  switch (shape) {
    case "grain":
      return <ellipse key={key} cx={x} cy={y} rx={5} ry={2.2} fill={fill} transform={t} />;
    case "round":
      return <circle key={key} cx={x} cy={y} r={n(4.5 + turn * 2.5)} fill={fill} />;
    case "slab":
      return <rect key={key} x={x - 14} y={y - 5} width={28} height={10} rx={4.5} fill={fill} transform={t} />;
    case "leaf":
      return <ellipse key={key} cx={x} cy={y} rx={14} ry={7} fill={fill} transform={t} />;
    case "disc":
      return (
        <g key={key}>
          <circle cx={x} cy={y} r={13} fill={fill} />
          <circle cx={x - 2} cy={y - 2} r={8} fill="#fff" opacity={0.18} />
        </g>
      );
    case "egg":
      return (
        <g key={key}>
          <ellipse cx={x} cy={y} rx={15} ry={12} fill="#FFFDF5" transform={t} />
          <circle cx={x} cy={y} r={6.5} fill="#F6B93B" />
        </g>
      );
    case "floret":
      return (
        <g key={key} fill={fill}>
          <circle cx={x} cy={y} r={7} />
          <circle cx={x + 7} cy={y + 3} r={5.5} />
          <circle cx={x - 5} cy={y + 6} r={5.5} />
        </g>
      );
    case "cream":
      return <path key={key} d={`M${x - 15} ${y}q8 -9 16 0t14 -1`} fill="none" stroke={fill} strokeWidth={5} strokeLinecap="round" transform={t} />;
  }
}

const COUNT: Record<Shape, number> = { grain: 26, round: 16, slab: 8, leaf: 11, disc: 5, egg: 2, floret: 7, cream: 5 };

export const Dish = memo(function Dish({ meal, className = "" }: { meal: Meal; className?: string }) {
  const random = seeded(Number(meal.id.slice(1)) * 7919 + 13);
  const looks = meal.ingredients.flatMap((i) => LOOKS.find(([re]) => re.test(i.name))?.[1] ?? []).slice(0, 5);
  const share = (Math.PI * 2) / looks.length;
  const start = random() * Math.PI * 2;

  return (
    <svg viewBox="0 0 200 200" className={`shrink-0 ${className}`} aria-hidden>
      <circle cx={100} cy={106} r={92} fill="#1D1D1F" opacity={0.1} />
      <circle cx={100} cy={100} r={94} fill="#FFFFFF" />
      <circle cx={100} cy={100} r={93.5} fill="none" stroke="#DEDEE3" />
      <circle cx={100} cy={100} r={BOWL + 2} fill="#E9E9EE" />
      <circle cx={100} cy={100} r={BOWL} fill={looks[0]?.base ?? "#EEE"} />
      {looks.length > 1 &&
        looks.map((l, i) => {
          const [x1, y1] = point(start + i * share, BOWL);
          const [x2, y2] = point(start + (i + 1) * share, BOWL);
          return <path key={i} d={`M100 100L${x1} ${y1}A${BOWL} ${BOWL} 0 ${share > Math.PI ? 1 : 0} 1 ${x2} ${y2}Z`} fill={l.base} />;
        })}
      {looks.flatMap((l, i) =>
        Array.from({ length: COUNT[l.shape] }, (_, k) => {
          // Square root spreads pieces evenly over the area; the margin keeps them in the bowl.
          const [x, y] = point(start + (i + 0.04 + random() * 0.92) * share, 8 + Math.sqrt(random()) * 56);
          return piece(l.shape, x, y, random(), l.bits[k % l.bits.length], `${i}-${k}`);
        }),
      )}
      <path d="M38 62A73 73 0 0 1 92 27" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.45} />
    </svg>
  );
});
