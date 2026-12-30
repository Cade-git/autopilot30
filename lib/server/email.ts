import { APP_NAME, SUPPORT_EMAIL } from "@/lib/config";
import { longDate, planName, type PaidSubscription } from "@/lib/subscription";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * The hook for the app's own emails. No email service is connected yet, so `send` is null and nothing goes out.
 * To connect one, set `send` to a function that delivers the message and throws when it can't. (Password emails are Supabase's.)
 */
export const mailer: { send: ((message: EmailMessage) => Promise<void>) | null } = { send: null };

/** `endsOn` is null when the subscription ended at once. */
export function cancellationEmail(to: string, was: PaidSubscription, endsOn: string | null, timeZone?: string): EmailMessage {
  return {
    to,
    subject: `Your ${APP_NAME} subscription is canceled`,
    text: [
      `Your ${APP_NAME} ${planName(was).toLowerCase()} is canceled. You won't be charged again.`,
      endsOn ? `You'll keep access until ${longDate(endsOn, timeZone)}.` : "Your last payment failed, so your subscription has ended.",
      `If you didn't ask for this, or have a billing question, write to ${SUPPORT_EMAIL}.`,
    ].join("\n\n"),
  };
}

/** Whether the email went out. The subscription is already canceled, so a failed email never undoes or hides that. */
export async function sendCancellationEmail(message: EmailMessage): Promise<boolean> {
  if (!mailer.send) return false;
  try {
    await mailer.send(message);
    return true;
  } catch {
    // Without the error's own text, which could hold the address.
    console.error("A cancellation email could not be sent");
    return false;
  }
}
