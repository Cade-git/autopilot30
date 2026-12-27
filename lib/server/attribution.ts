import { cookies } from "next/headers";
import { creatorCode, REF_COOKIE } from "../referral";
import { db } from "./supabase";

/**
 * Who sent a new account (signup_attributions). It is written once, when the account is made, so the credit follows
 * the person to every device. Signing up and paying have to work without it, so problems are only logged.
 */
const cookieRef = async () => creatorCode((await cookies()).get(REF_COOKIE)?.value);

export async function recordSignupRef(userId: string): Promise<void> {
  const ref = await cookieRef();
  if (!ref) return;
  try {
    await db("record_signup_ref", { p_user: userId, p_ref: ref });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not record who sent an account");
  }
}

/** Who gets the credit when this account pays: whoever sent the sign-up, or else the link this browser came through. */
export async function creditedRef(userId: string): Promise<string | null> {
  try {
    const ref = creatorCode(await db<string | null>("get_signup_ref", { p_user: userId }));
    if (ref) return ref;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read who sent an account");
  }
  return cookieRef();
}
