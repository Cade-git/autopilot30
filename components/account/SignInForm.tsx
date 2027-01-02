"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { GoogleButton } from "@/components/brand/GoogleButton";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { Button } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { hideUntilKnown } from "@/lib/deviceOwner";
import { handOverDevice } from "@/lib/signedInHere";
import { useApp } from "@/lib/store";
import { clickwrapReady } from "@/lib/clickwrap";
import { CONSENT_VERSION } from "@/lib/consentVersion";
import { ELIGIBILITY_NOTE, type BillingPlan } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { hasPendingQuiz, signedInDestination } from "@/lib/onboardingGate";
import { readStoredUtmSource } from "@/lib/refHeadCapture";
import { resetProblem } from "@/lib/resetProblem";
import { readStoredRef } from "@/lib/sharePlan";
import { AUTH_TITLE, AuthBrand, CLICKWRAP_FLOW, Problem } from "./authFrame";
import { useHydrated } from "./useHydrated";
import { TextField } from "./TextField";

const PROBLEMS: Record<string, string> = {
  bad_email: "Check your email address.",
  no_password: "Enter your password.",
  bad_password: "That password is too short or too easy to guess. Use at least 8 characters.",
  email_taken: "You have an account. Sign in instead.",
  wrong_login: "That email and password don't match. Used Google before? Continue with Google.",
  not_agreed: "Check the box to agree before you create an account.",
  consent_outdated: "The Terms of Service or Privacy Policy changed since this page loaded. Refresh this page, then try again.",
  slow_down: "Too many tries. Wait a while and try again.",
  not_open: "Accounts aren't open yet. Please try again in a little while.",
};
export const problemText = (error: unknown) =>
  Object.hasOwn(PROBLEMS, String(error)) ? PROBLEMS[String(error)] : "That didn't work just now. Check your connection and try again.";

/** What `?problem=` may say. Only our own redirects set it, but anyone can write a link, so nothing else gets through. */
export function linkProblemText(problem: string | null | undefined): string | null {
  if (!problem?.trim()) return null;
  if (problem === "google") return "Google sign-in didn't finish. Please try again.";
  return problemText(problem === "consent_outdated" ? problem : null);
}

type Mode = "signup" | "signin" | "forgot";
const TEXT: Record<Mode, { title: string; button: string }> = {
  signup: { title: "Create your account", button: "Create account" },
  signin: { title: "Welcome back", button: "Sign in" },
  forgot: { title: "Reset your password", button: "Email me a link" },
};
const signupCopy = (quizDone: boolean) =>
  isPaywallEnabled()
    ? TEXT.signup
    : { title: quizDone ? "Create your free account to unlock your plan" : "Create your free account", button: "Create Free Account" };
/** Under 360px wide the two links under Sign in are a touch smaller, so they share one row and stay on the first screen. */
const link = "min-h-11 px-2 font-semibold text-link max-[359px]:px-1.5 max-[359px]:text-body-sm";
/** A new password has to be this long. The server checks it too. */
export const MIN_PASSWORD = 8;
/**
 * What the form itself can see is wrong before anything is sent, so the answer comes in the app's own words and style
 * instead of the browser's bubble. "password" means the hint under the box turns into the message.
 */
export function signUpProblem(emailOk: boolean, password: string): "email" | "password" | null {
  if (!emailOk) return "email";
  return password.length < MIN_PASSWORD ? "password" : null;
}
/** 44px hit area without stretching wrapped legal lines. Matches Clickwrap. */
const legalLink =
  "relative z-10 -my-3 inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap px-0.5 align-middle underline underline-offset-2";

interface Props {
  next: BillingPlan | null;
  returnTo?: string | null;
  google: boolean;
  googleFailed: boolean;
  problem?: string | null;
  legal: boolean;
  start?: Mode;
}

export function SignInForm({ next, returnTo = null, google, googleFailed, problem = null, legal, start }: Props) {
  const { stopSaving } = useApp();
  const [mode, setMode] = useState<Mode>(start ?? (next ? "signup" : "signin"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const sentBox = useRef<HTMLParagraphElement>(null);
  // The form is gone once the link is sent: a keyboard or screen reader lands on what took its place.
  useEffect(() => { if (sent) sentBox.current?.focus({ preventScroll: true }); }, [sent]);
  const [agreed, setAgreed] = useState(false);
  /** Sign-up was tried with a password under 8 characters. The hint says so until the password is long enough. */
  const [shortPassword, setShortPassword] = useState(false);
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(() => (googleFailed && google ? null : linkProblemText(problem)));
  const problemId = useId();
  const badEmail = error === PROBLEMS.bad_email;
  const noPassword = error === PROBLEMS.no_password;
  const [googleError, setGoogleError] = useState(() => (googleFailed && google ? linkProblemText("google") : null));
  /** True until the device is read, because most people sign up right after the quiz. */
  const [quizDone, setQuizDone] = useState(true);
  useLayoutEffect(() => setQuizDone(hasPendingQuiz()), []);
  const here = next ? `/signin?next=${next}` : returnTo ? `/signin?next=${encodeURIComponent(returnTo)}` : "/signin";
  const googleNext = next ?? returnTo;
  const needsAgreement = mode === "signup";
  const ready = !needsAgreement || clickwrapReady(agreed);
  const googleParams = new URLSearchParams();
  if (googleNext) googleParams.set("next", googleNext);
  if (mode === "signup") {
    googleParams.set("consent", "1");
    googleParams.set("consentVersion", CONSENT_VERSION);
  }
  const [storedAttr, setStoredAttr] = useState({ ref: null as string | null, utm: null as string | null });
  useEffect(() => {
    setStoredAttr({ ref: readStoredRef(), utm: readStoredUtmSource() });
  }, []);
  if (storedAttr.ref) googleParams.set("ref", storedAttr.ref);
  if (storedAttr.utm) googleParams.set("utm_source", storedAttr.utm);
  const googleHref = googleParams.size ? `/api/auth/google?${googleParams}` : "/api/auth/google";

  const change = (m: Mode) => { setMode(m); setError(null); setGoogleError(null); setSent(false); setShortPassword(false); };

  async function submit(form: HTMLFormElement) {
    if (busy || !ready) return;
    // The browser's own check is off on this form (noValidate), so its rules are read here.
    const box = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
    const ok = (name: string) => box(name)?.checkValidity() ?? true;
    // An older password may be short, so signing in only asks for one.
    const wrong = mode === "signup" ? signUpProblem(ok("email"), password) : !ok("email") ? "email" : ok("password") ? null : "password";
    setShortPassword(mode === "signup" && wrong === "password");
    setError(wrong === "email" ? PROBLEMS.bad_email : wrong && mode === "signin" ? PROBLEMS.no_password : null);
    if (wrong) return box(wrong)?.focus();
    setBusy(true);
    setError(null);
    setGoogleError(null);
    const ref = mode === "signup" ? readStoredRef() : null;
    const utm = mode === "signup" ? readStoredUtmSource() : null;
    const { status, data } = await postJson(
      `/api/auth/${mode}`,
      mode === "forgot" ? { email } : { email, password, ...(needsAgreement ? { agreed, consentVersion: CONSENT_VERSION } : {}), ...(ref ? { ref } : {}), ...(utm ? { utm_source: utm } : {}) },
    );
    if (status === 200 && mode !== "forgot") {
      await handOverDevice(stopSaving);
      // Quiz-first sign-up: keep the local plan and open Today after this reload syncs it.
      if (hasPendingQuiz()) return window.location.assign(signedInDestination(false, true));
      if (returnTo) return window.location.assign(returnTo);
      return window.location.assign(here); // signed in: the page decides where to go
    }
    setBusy(false);
    if (status === 200) setSent(true);
    else setError(mode === "forgot" && !["bad_email", "not_open"].includes(String(data.error)) ? resetProblem(data.error) : problemText(data.error));
  }

  return (
    // Sign-up on a wide screen: what it is on the left, the agreement and the form on the right, so it all fits one screen.
    <div className={`w-full ${mode === "signup" ? "lg:grid lg:grid-cols-2 lg:items-center lg:gap-x-12" : ""}`} data-auth={mode}>
      <div>
      <AuthBrand />
      <h1 className={AUTH_TITLE}>{mode === "signup" ? signupCopy(quizDone).title : TEXT[mode].title}</h1>
      <p className="mb-4 mt-1.5 text-body-sm text-muted [@media(max-height:600px)]:mb-3">
        {mode === "forgot"
          ? "We'll email you a link to choose a new one."
          : mode === "signup" && !isPaywallEnabled()
            ? google && hydrated && quizDone
              // Google here also signs in an account that exists. Both lines take the same room from 320px up, so the swap moves nothing.
              ? "Free account · No credit card. If your account already has a plan, we'll open that one."
              : "Free account · No credit card. Your plan stays with you on every device you sign in on."
            : mode === "signin" && hydrated && quizDone
              ? "If this account already has a plan, we'll open that one, not the new one."
              : "Your plan and progress are saved to your account, on every device you sign in on."}
      </p>
      </div>
      <div>
      {needsAgreement && (
        <div className={`mb-3 ${CLICKWRAP_FLOW}`}>
          <p className="mb-2 text-sm font-semibold">{ELIGIBILITY_NOTE}.</p>
          <Clickwrap checked={agreed} onChange={setAgreed} />
        </div>
      )}
      {google && mode !== "forgot" && (
        <>
          {ready ? (
            <GoogleButton href={googleHref} onLeave={hideUntilKnown}>
              Continue with Google
            </GoogleButton>
          ) : (
            <GoogleButton disabled>Continue with Google</GoogleButton>
          )}
          {googleError && <Problem className="mt-2">{googleError}</Problem>}
          {/* The line keeps its room once the box is ticked, so nothing below it moves. */}
          {needsAgreement && (
            <p className={`mb-3.5 mt-1.5 text-center text-sm leading-5 text-muted ${ready ? "invisible" : ""}`} aria-hidden={ready}>
              Check the box above to continue.
            </p>
          )}
          <div className={`${needsAgreement ? "mb-3" : "my-3"} flex items-center gap-3`} role="separator" aria-label="or">
            <span className="h-px flex-1 bg-line" aria-hidden />
            <span className="text-sm text-muted">or</span>
            <span className="h-px flex-1 bg-line" aria-hidden />
          </div>
        </>
      )}
      {needsAgreement && !google && (
        <p className={`mb-3 text-center text-sm leading-5 text-muted ${ready ? "invisible" : ""}`} aria-hidden={ready}>
          Check the box above to continue.
        </p>
      )}
      {sent ? (
        <p ref={sentBox} tabIndex={-1} role="status" className="flex items-start gap-2.5 rounded-control bg-brand-tint p-3 text-sm outline-none">
          <CircleCheck size={20} strokeWidth={1.75} className="shrink-0 text-link" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">If {email} has an account, a link is on its way. Check your spam folder too.</span>
        </p>
      ) : (
        <form method="post" noValidate className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
          <TextField label="Email" type="email" name="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => { setEmail(e.target.value); if (badEmail) setError(null); }} aria-invalid={badEmail || undefined} aria-describedby={badEmail ? problemId : undefined} />
          {mode !== "forgot" && (
            <TextField
              label="Password" type="password" name="password" value={password}
              onChange={(e) => { setPassword(e.target.value); if (noPassword) setError(null); if (e.target.value.length >= MIN_PASSWORD) setShortPassword(false); }}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? MIN_PASSWORD : undefined} hint={mode === "signup" ? "At least 8 characters." : undefined}
              hintIsProblem={mode === "signup" && shortPassword}
              {...(noPassword && { "aria-invalid": true, "aria-describedby": problemId })}
            />
          )}
          {/* Room for the message, so the button does not move when one shows: two lines, and one on sign-up, the long screen. The forgot form is short, so on a narrow phone it keeps a third. */}
          <div id={problemId} className={`${mode === "signup" ? "!mt-1 min-h-5" : mode === "forgot" ? "!mt-1.5 min-h-10 max-[359px]:min-h-[60px]" : "!mt-1.5 min-h-10"}`}>
            {error && <Problem>{error}</Problem>}
          </div>
          {/* Busy is not `disabled`: that would drop the keyboard's place, and a failed try would start again from the top of the page. */}
          <Button type={hydrated ? "submit" : "button"} disabled={!ready} aria-disabled={busy || !ready} className={mode === "signup" ? "!mt-1" : "!mt-1.5"}>
            {busy ? "One moment…" : ready ? (mode === "signup" ? signupCopy(quizDone).button : TEXT[mode].button) : "Agree to continue"}
          </Button>
        </form>
      )}
      <div className="mt-2 flex flex-wrap justify-center [@media(max-height:600px)]:mt-0">
        {mode !== "signin" && <button type="button" className={link} onClick={() => change("signin")}>I have an account</button>}
        {mode !== "signup" && <button type="button" className={link} onClick={() => change("signup")}>Create an account</button>}
        {mode === "signin" && <button type="button" className={link} onClick={() => change("forgot")}>Forgot password?</button>}
      </div>
      {legal && mode === "signin" && (
        <p className="mt-3 text-center text-sm leading-5 text-muted">
          Read the{" "}
          <Link href="/terms" target="_blank" rel="noopener noreferrer" className={legalLink}>
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" rel="noopener noreferrer" className={legalLink}>
            privacy policy
          </Link>{" "}
          before you continue.
        </p>
      )}
      </div>
    </div>
  );
}
