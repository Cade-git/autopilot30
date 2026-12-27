/** Creators' and friends' links: easylean.app/r/maddox or easylean.app/?ref=maddox. This cookie is the only place the code is kept. The newest link a visitor opened gets the credit. */
export const REF_COOKIE = "el_ref";
export const REF_DAYS = 30;

/** A creator's code in its one spelling, or null when it can't be one. The database checks the same pattern. */
export function creatorCode(raw: unknown): string | null {
  const code = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return /^[a-z0-9][a-z0-9_-]{1,31}$/.test(code) ? code : null;
}

/** Out of reach of scripts, and sent along when somebody arrives from another site. */
export const refCookie = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: REF_DAYS * 86_400,
});
