import type { Instrumentation } from "next";
import { cleanError } from "@/lib/insights/clean";

/** Faults on the server. Only the page's address without its search words goes along, never headers or cookies. */
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { errorsOn, sendToSentry } = await import("@/lib/server/sentry");
  if (errorsOn()) await sendToSentry(cleanError(error, request.path, { browser: "Server", system: "Server" }));
};
