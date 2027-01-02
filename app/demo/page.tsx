import { Suspense } from "react";
import { DemoQuickEntry } from "@/components/demo/DemoQuickEntry";
import { DemoQuiz } from "@/components/demo/DemoQuiz";
import { Skeleton } from "@/components/layout/AppScreen";

export const metadata = { title: "EasyLean demo", robots: { index: false, follow: false } };

/** Hidden quiz demo. Starts on question 1 with a fresh client-only session. */
export default function DemoEntryPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <DemoQuickEntry />
      <DemoQuiz reset />
    </Suspense>
  );
}
