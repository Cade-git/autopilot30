import { Suspense } from "react";
import { DemoQuiz } from "@/components/demo/DemoQuiz";
import { Skeleton } from "@/components/layout/AppScreen";

export const metadata = { title: "Edit demo stats", robots: { index: false, follow: false } };

/** Hidden demo settings path: edit quiz answers without leaving the client-only session. */
export default function DemoEditPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <DemoQuiz edit />
    </Suspense>
  );
}
