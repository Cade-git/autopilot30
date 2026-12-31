/** How a tap on a share button ended. */
export type ShareTextOutcome = "shared" | "cancelled" | "copied" | "failed";

/** What the device offers: its share sheet, if it has one, and a way to put text on the clipboard. */
export interface ShareDevice {
  share?: (data: { title: string; text: string }) => Promise<void>;
  copy: (text: string) => Promise<boolean>;
}

const isAbort = (error: unknown) => typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AbortError";

/**
 * The share sheet where there is one. Where there is none, or it refuses, the text goes to the clipboard instead,
 * so the tap always ends in something the person can be told about. Closing the share sheet is a choice, not a failure.
 */
export async function shareOrCopyText(text: string, title: string, device: ShareDevice): Promise<ShareTextOutcome> {
  if (device.share) {
    try {
      await device.share({ title, text });
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
    }
  }
  return (await device.copy(text).catch(() => false)) ? "copied" : "failed";
}

/** The clipboard, with the older way for a browser that has no clipboard API or keeps it for secure pages. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused: try the older way.
  }
  try {
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    return done;
  } catch {
    return false;
  }
}

/** This device, as `shareOrCopyText` wants it. */
export function thisDevice(): ShareDevice {
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return { share: canShare ? (data) => navigator.share(data) : undefined, copy: copyText };
}
