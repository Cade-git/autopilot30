import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { APP_NAME } from "@/lib/config";

export const metadata = { title: `That page isn't here: ${APP_NAME}` };

export default function NotFound() {
  return (
    <RecoveryScreen
      title="That page isn't here"
      body="The link may be old, or the page moved."
      primaryLabel="Go to the home page"
      primaryHref="/"
      showTodayLink="signedIn"
    />
  );
}
