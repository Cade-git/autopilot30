import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { ACCESS_COOKIE, checkAccess } from "@/lib/server/access";

/** Buyers only. The plan itself is also refused without a purchase, in app/api/plan. */
export default async function OnboardingPage() {
  const { paid } = await checkAccess((await cookies()).get(ACCESS_COOKIE)?.value);
  if (!paid) redirect("/#price");
  return (
    <Suspense fallback={<Skeleton />}>
      <Onboarding />
    </Suspense>
  );
}
