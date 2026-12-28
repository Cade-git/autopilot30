import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { business } from "@/lib/server/business";

export const metadata = { title: `Privacy: ${APP_NAME}` };

function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-link underline underline-offset-2">
      {children}
    </a>
  );
}

// Every statement here describes what the code does. Change it when the code changes.
export default function PrivacyPage() {
  const b = business();
  if (!b) notFound();
  return (
    <LegalPage
      title="Privacy"
      sections={[
        // Until a legal name is set in BUSINESS_NAME, don't write "EasyLean is run by EasyLean".
        ["Who we are", b.name === APP_NAME
          ? `This page covers the ${APP_NAME} website and app. Questions: ${b.email}.`
          : `${APP_NAME} is run by ${b.name}. Questions: ${b.email}.`],
        ["Who can use it", `${APP_NAME} is only for adults aged 18 to 80. Please don't make an account or give us any information if you are younger or older.`],
        ["What we collect and why", (
          <ul className="list-disc space-y-2 pl-5">
            <li><b className="text-ink">Your email address</b>, so you can sign in and we can answer you.</li>
            <li><b className="text-ink">Quiz answers</b> (sex, age, height, weights, activity level, gym access, meals a day, food preference, and foods you like or avoid), to work out your calorie, protein and step targets and pick your meals.</li>
            <li><b className="text-ink">Your plan and what you record</b> (meals, swaps, favorites, meals you mark as eaten, extra foods you log, your own recipes, weigh-ins, steps, water, workouts and grocery checks), to run the app, show your progress and suggest changes.</li>
            <li><b className="text-ink">A review</b>, if you send one: your rating, your comment and whether we may feature it.</li>
            <li><b className="text-ink">How you found us</b>: if the link you followed carries a referral code or source, your browser keeps it. A referral code is saved with your account if you sign up with an email and password.</li>
          </ul>
        )],
        ["Where it is kept", <>Before you make an account, your quiz answers and plan stay in your browser. After that, they are saved to your account so they are there on every device you sign in on. Supabase provides our database and sign-in system and stores this data for us (<Out href="https://supabase.com/privacy">Supabase privacy policy</Out>). A copy stays in your browser so the app works offline; signing out removes it. Vercel hosts the website and app. We don&apos;t sell your data or use it for advertising.</>],
        ["Recipe photos and AI", <>If you add a recipe from a photo or pasted text, our server passes that photo or text to Google Gemini, an AI service, so it can fill in the title, ingredients, steps, and macros. We don&apos;t keep the photo or the original pasted text. We save only the recipe you choose to save. Google may keep what it receives for a time, and depending on the type of service used, Google may use it to improve its products and people may review it (<Out href="https://ai.google.dev/gemini-api/terms">Gemini API terms</Out>). Please do not upload medical records or sensitive personal photos, or anything else private. The AI can make mistakes, so check every field before saving. You can type a recipe in yourself instead, and then nothing goes to Google.</>],
        ["Food search", "When you search for a food, we send the words or barcode number you typed to USDA FoodData Central and Open Food Facts to find matches. We don't send them your name, email address or account."],
        ["Push notifications", "If you turn on push notifications, we store the browser push subscription endpoint and keys, your browser type, plus your reminder times and timezone, so we can send the alerts you asked for. They are delivered through the push service of your browser or phone. You can turn them off in Settings at any time."],
        ["Signing in", "If you use a password, our server passes it to Supabase, which stores it in scrambled form. We don't store it ourselves. If you continue with Google, Google tells us your name, email address and profile picture, and Supabase keeps them with your account. To stop password guessing, we count sign-in tries per visitor in scrambled form, normally for up to two days. Like most websites, our hosting provider may log your IP address and the pages requested."],
        ["Payments", <>{isPaywallEnabled() ? "" : "Paid subscriptions aren't on sale right now, and a free account sends nothing to Stripe. "}If you buy a subscription, Stripe handles the payment. Stripe collects your card and contact details; we never see your full card number. We send Stripe your email address, and can see your payments and the status of your subscription. Stripe explains what it does with your data in the <Out href="https://stripe.com/privacy">Stripe privacy policy</Out>.</>],
        ["Cookies and browser storage", "We use cookies to keep you signed in, to protect signing in with Google (15 minutes), and, for the team only, to open hidden demo or filming sessions. We don't use advertising or tracking cookies. Your browser's storage also holds the offline copy of your plan, any referral code or source, and small settings such as banners you closed."],
        ["How long we keep it", "We keep your account and what you record until you delete it. We don't delete inactive accounts automatically. Our providers (Supabase, Vercel, Google and Stripe) may keep logs, backups or records for longer under their own policies."],
        ["Deleting your data", `You can delete your account in Settings or on the Account page at any time. That ends any paid subscription and removes your account, plan, logs, recipes, reviews and reminder settings from our database. It can't be undone. It doesn't remove records Stripe keeps about payments, or what Google received when you added a recipe with AI.`],
        ["Your choices", `Write to ${b.email} to ask what we hold about you or to have it corrected.`],
      ]}
    />
  );
}
