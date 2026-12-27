import { RecoveryScreen } from "@/components/layout/RecoveryScreen";

export default function NotFound() {
  return (
    <RecoveryScreen
      title="That page isn't here"
      body="The link may be old, or the page moved. Your plan is still on Today."
      primaryLabel="Back to Today"
      primaryHref="/today"
      showTodayLink={false}
    />
  );
}
