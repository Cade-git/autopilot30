import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";

export const metadata = { title: `Privacy: ${APP_NAME}` };

// Every statement here describes what the code does. Change it when the code changes.
export default function PrivacyPage() {
  const b = business();
  if (!b) notFound();
  return (
    <LegalPage
      title="Privacy"
      sections={[
        ["Who we are", `${APP_NAME} is run by ${b.name}. Questions: ${b.email}.`],
        ["What we save", "Your account holds your email address, quiz answers (sex, age, height, weights, activity level and food preference), plan, meals, custom recipes, weigh-ins, steps, water, workouts and grocery checks, so they are there on every device you sign in on. A copy stays in your browser so the app works offline; signing out removes it. Supabase stores this data for us. We don't sell it or use it for advertising."],
        ["Recipe photos and AI", "If you add a recipe from a photo or pasted text, we send that photo or text to Google Gemini so it can fill in the title, ingredients, steps, and macros. Please do not upload medical records or sensitive personal photos. You can edit every field before saving. If Gemini is unavailable, we fall back to a simple text parser or a blank template."],
        ["Push notifications", "If you turn on push notifications, we store the browser push subscription endpoint and keys, plus your reminder times and timezone, so we can send the alerts you asked for. You can turn them off in Settings at any time."],
        ["Signing in", "Supabase handles passwords and stores them scrambled; we never see yours. If you continue with Google, Google tells us your name, email address and profile picture. To stop password guessing, we count sign-in tries per visitor in scrambled form for up to two days. Like most websites, our hosting provider may log your IP address and the pages requested."],
        ["Payments", "Stripe handles payments. Stripe collects your card and contact details; we never see your full card number. We send Stripe your email address, and can see your payments and the status of your subscription. If a creator's link brought you here, their code is saved with your subscription. See Stripe's privacy policy for what it does with your data."],
        ["Cookies", "One cookie keeps you signed in. One protects signing in with Google and lasts 15 minutes. If you arrive through a creator's or friend's link, a third one remembers the code of the first one for 30 days. If you make an account, that code is saved with it, so we know who sent you and can pay creators if you subscribe. We don't use advertising cookies, and creators never see who you are."],
        ["Counting visits", "We count a few steps ourselves, without outside trackers: finishing the quiz, seeing the plan, signing up, using the app on days 1, 2 and 7, and tapping Share. We save the step, the day and the code of the link you came through, and your account if you have one, but not your IP address or device. If you delete your account, only the anonymous count stays."],
        ["Your choices", `You can delete your account and everything in it on the Account page, at any time. Stripe keeps payment records for as long as the law requires. Write to ${b.email} to ask what we hold about you or to have it corrected.`],
        ["Age", `${APP_NAME} is for adults aged 18 and over.`],
      ]}
    />
  );
}
