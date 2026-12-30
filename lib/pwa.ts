/** Left by the banner before the guide. Only read: whoever closed that gets one offer of the guide (lib/ui/a2hsState.ts). */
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

export type InstallPlace = "iphone_safari" | "iphone_browser" | "iphone_in_app" | "ipad" | "android" | "android_in_app" | "other";

/** Pages opened inside another app. Many of them name Safari or Chrome too, so this is asked first. */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|trill_|Snapchat|LinkedInApp|Pinterest|Twitter|\bLine\/|GSA\//i;
const NAMED = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|OPX\/|DuckDuckGo|Ddg\/|YaBrowser|Brave|Focus\/|UCBrowser|Mercury|Aloha/i;

/** Which way to the Home Screen this browser has. Only an iPhone's Safari and Android get a card; the rest can open the guide themselves. */
export function installPlace(userAgent = "", platform = "", maxTouchPoints = 0): InstallPlace {
  if (/Android/i.test(userAgent)) return IN_APP.test(userAgent) || /; wv\)/.test(userAgent) ? "android_in_app" : "android";
  if (/iPhone|iPod/.test(userAgent)) {
    if (IN_APP.test(userAgent)) return "iphone_in_app";
    if (NAMED.test(userAgent)) return "iphone_browser";
    // Safari says both. A page shown inside an app usually leaves one out.
    return /Version\/[\d.]+.*Safari\//.test(userAgent) ? "iphone_safari" : "iphone_in_app";
  }
  return isIosDevice(userAgent, platform, maxTouchPoints) ? "ipad" : "other";
}
