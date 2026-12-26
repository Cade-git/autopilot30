import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { checkAccess } from "@/lib/server/access";

/** Buyers only. The plan itself is also refused without a purchase, in app/api/plan. */
export default async function OnboardingPage() {
  const access = await checkAccess();
  if (access !== "unreachable" && !access.paid) redirect("/#price");
  return (
    <Suspense fallback={<Skeleton />}>
      <Onboarding />
    </Suspense>
  );
}
