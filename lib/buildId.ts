/**
 * Build id baked into the client and returned by /api/version.
 * Read NEXT_PUBLIC_BUILD_ID with a static property access so Next inlines it.
 */
export function resolveBuildId(env?: Record<string, string | undefined>): string {
  if (env) {
    return env.NEXT_PUBLIC_BUILD_ID || env.VERCEL_GIT_COMMIT_SHA || env.VERCEL_DEPLOYMENT_ID || "dev";
  }
  return process.env.NEXT_PUBLIC_BUILD_ID || process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "dev";
}

/** First 7 characters, for the Settings footer. */
export function shortBuildId(id = resolveBuildId()): string {
  const value = id.trim() || "dev";
  return value.slice(0, 7);
}
