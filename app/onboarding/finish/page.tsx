import { FinishSetup } from "@/components/onboarding/FinishSetup";

export const metadata = { title: "Finish setting up your plan", robots: { index: false } };

/** Short recovery quiz for signed-in people whose saved plan is missing required answers. */
export default function FinishSetupPage() {
  return <FinishSetup />;
}
