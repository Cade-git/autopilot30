import Link from "next/link";
import { LegalPage, LegalText } from "@/components/legal/LegalPage";
import { APP_NAME, ELIGIBILITY_NOTE, SUPPORT_EMAIL } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";

export const metadata = { title: `Support: ${APP_NAME}`, alternates: { canonical: "/support" } };

const tapLink = "legal-document-tap";

/** Always available so anyone can reach support signed out, the same way /refunds stays up. */
export default function SupportPage() {
  const paywall = isPaywallEnabled();
  return (
    <LegalPage
      title="Support"
      intro={
        <>
          <p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className={tapLink}>
              Email {SUPPORT_EMAIL}
            </a>
          </p>
          <p>We usually reply within a couple of days.</p>
        </>
      }
      sections={[
        {
          id: "policies",
          heading: "1. Policies",
          body: (
            <ul>
              <li>
                <Link href="/refunds" className={tapLink}>
                  Refunds
                </Link>
              </li>
              <li>
                <Link href="/terms" className={tapLink}>
                  Terms
                </Link>
              </li>
              <li>
                <Link href="/privacy" className={tapLink}>
                  Privacy
                </Link>
              </li>
              <li>
                <Link href="/consumer-health-data" className={tapLink}>
                  Consumer Health Data Privacy Policy
                </Link>
              </li>
            </ul>
          ),
        },
        {
          id: "cancel",
          heading: "2. Cancel",
          body: paywall ? (
            <LegalText>
              {`Open ${APP_NAME} Settings or Account, tap Cancel subscription, then confirm. You'll keep ${APP_NAME} access through the end of the period you already paid for. A subscription bought in an app store is canceled in that store's subscription settings.`}
            </LegalText>
          ) : (
            <p>
              {APP_NAME} is free to use, and paid subscriptions aren&apos;t on sale, so there is no subscription to cancel. If paid subscriptions are offered later, this page will explain how to cancel. A subscription bought on the website would be canceled in {APP_NAME} Settings or Account, through Stripe&apos;s billing page. A subscription bought in an app store would be canceled in that store&apos;s subscription settings. You can write to{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className={tapLink}>
                {SUPPORT_EMAIL}
              </a>{" "}
              with a billing question.
            </p>
          ),
        },
        {
          id: "faq",
          heading: "3. FAQ",
          body: (
            <>
              <p>
                <strong>How do I delete my account?</strong>
              </p>
              <p>
                You can delete your account at any time from Settings or from your Account page. In Settings, open Delete account, then tap Delete my account. Deletion takes effect immediately and cannot be undone.
              </p>
              <p>
                <strong>How do I reset my password?</strong>
              </p>
              <p>
                On the sign-in page, tap Forgot password? and enter your email. If that email has an account, a link is on its way. Check your spam folder too. The link opens <Link href="/reset" className={tapLink}>/reset</Link>, where you choose a new password. In Settings, Set or change password emails the same link.
              </p>
              <p>
                <strong>How do I change food preferences or targets?</strong>
              </p>
              <p>
                In Settings, open Food Preferences to change foods to avoid and liked foods. Open Plan & Targets to change your plan and targets.
              </p>
              <p>
                <strong>Is {APP_NAME} medical advice?</strong>
              </p>
              <p>
                {APP_NAME} provides general wellness information and estimates only. It is not medical advice, and results are not guaranteed. Talk to a doctor before starting a new diet or exercise routine, especially if you are pregnant or breastfeeding, have a medical condition, take medicine, or have had an eating disorder.
              </p>
              <p>
                <strong>Who can use {APP_NAME}?</strong>
              </p>
              <p>
                {ELIGIBILITY_NOTE}. The Service is intended only for adults aged 18 or older. The Service will not create a plan for anyone younger than 18, and permission from a parent or guardian does not change this requirement.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
