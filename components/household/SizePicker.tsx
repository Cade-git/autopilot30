import { SlidingPills } from "@/components/ui/SlidingPills";

/** How many eat dinner, the person using the app included. */
export function SizePicker({ value, onChange, id = "household-size" }: { value: number; onChange: (size: number) => void; id?: string }) {
  return (
    <SlidingPills
      items={[1, 2, 3, 4].map((n) => ({ id: String(n), label: n === 1 ? "Just me" : String(n) }))}
      value={String(value)}
      onChange={(n) => onChange(Number(n))}
      layoutId={id}
      ariaLabel="How many people you cook dinner for, you included"
      role="radiogroup"
      className="w-full"
      itemClassName="min-w-0 px-1 text-body-sm"
    />
  );
}
