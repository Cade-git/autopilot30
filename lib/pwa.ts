/** Device-only dismiss so a closed install hint stays gone after reload. */
export const INSTALL_DISMISS_KEY = "easyLean.installBannerDismissed";

export function isIosDevice(userAgent = "", platform = "", maxTouchPoints = 0): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
}

export function isStandaloneDisplay(matchStandalone: boolean, navigatorStandalone?: boolean): boolean {
  return matchStandalone || navigatorStandalone === true;
}

export function readInstallDismissed(storage?: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(INSTALL_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeInstallDismissed(storage?: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(INSTALL_DISMISS_KEY, "1");
  } catch {
    // Private mode can block storage; the in-memory dismiss still hides the banner.
  }
}

/** "Want tomorrow's meals each morning?" is asked once on a device. */
const REMINDERS_ASKED_KEY = "easyLean.remindersAsked";

export function readRemindersAsked(storage?: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(REMINDERS_ASKED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeRemindersAsked(storage?: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(REMINDERS_ASKED_KEY, "1");
  } catch {
    // Private mode can block storage; it stays hidden until the page is opened again.
  }
}

/** Picked in onboarding, before there is an account to save it to or a permission to ask for. */
const REMINDERS_WANTED_KEY = "easyLean.remindersWanted";

export function readRemindersWanted(storage?: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(REMINDERS_WANTED_KEY) === "1";
  } catch {
    return false;
  }
}

/** False for somebody who signed up before the quiz and so never got to pick. */
export function sawReminderPicks(storage?: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(REMINDERS_WANTED_KEY) != null;
  } catch {
    return true;
  }
}

export function writeRemindersWanted(wanted: boolean, storage?: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(REMINDERS_WANTED_KEY, wanted ? "1" : "0");
  } catch {
    // Private mode can block storage; they can still switch reminders on in Settings.
  }
}

export type InstallPlace = "iphone_safari" | "iphone_browser" | "iphone_in_app" | "other";

/** Where the Share button is, or whether there is one. A page opened inside another app can't be added at all. */
export function installPlace(userAgent = "", platform = "", maxTouchPoints = 0): InstallPlace {
  if (!isIosDevice(userAgent, platform, maxTouchPoints)) return "other";
  if (/FBAN|FBAV|Instagram|TikTok|musical_ly|Snapchat|Pinterest|LinkedInApp|GSA\//i.test(userAgent)) return "iphone_in_app";
  return /CriOS|FxiOS|EdgiOS|DuckDuckGo/i.test(userAgent) ? "iphone_browser" : "iphone_safari";
}

export function installBannerCopy(ios: boolean, appName: string): string {
  return ios ? `On iPhone, tap Share, then Add to Home Screen` : `Add ${appName} to your home screen`;
}
