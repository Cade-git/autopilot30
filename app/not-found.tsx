import { RecoveryScreen } from "@/components/layout/RecoveryScreen";

export default function NotFound() {
  return (
    <RecoveryScreen
      title="That page isn't here"
      body="The link may be old, or the page moved."
      primaryLabel="Go to the home page"
      primaryHref="/"
      showTodayLink={false}
    />
  );
}
