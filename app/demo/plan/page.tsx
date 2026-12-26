import { DemoPlan } from "@/components/demo/DemoPlan";

export const metadata = { title: "Your demo plan", robots: { index: false } };

/** Hidden demo plan reveal after the quiz. */
export default function DemoPlanPage() {
  return <DemoPlan />;
}
