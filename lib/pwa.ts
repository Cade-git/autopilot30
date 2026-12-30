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

export function installBannerCopy(ios: boolean, appName: string): string {
  return ios ? `On iPhone, tap Share, then Add to Home Screen` : `Add ${appName} to your home screen`;
}
