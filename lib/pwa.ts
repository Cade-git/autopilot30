/** Written by the old install banner. Only read now: whoever closed that one is not asked again. */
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
export const REMINDERS_ASKED_KEY = "easyLean.remindersAsked";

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
export const REMINDERS_WANTED_KEY = "easyLean.remindersWanted";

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

/** The one Home Screen card on Today: "closed" once it is answered, or the day it was seen without an answer. */
export const INSTALL_CARD_KEY = "easylean:a2hs:card";

/**
 * Whether the card is over for this device. An answer to the old banner counts. One that was seen and left alone goes
 * with its day, so nobody is asked twice.
 */
export function installCardOver(storage: Pick<Storage, "getItem"> | null | undefined, today: string): boolean {
  if (readInstallDismissed(storage)) return true;
  try {
    const note = storage?.getItem(INSTALL_CARD_KEY);
    return !!note && note !== today;
  } catch {
    return false;
  }
}

export function writeInstallCard(note: string, storage?: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(INSTALL_CARD_KEY, note);
  } catch {
    // Private mode can block storage; it stays closed until the page is opened again.
  }
}

/** Set when the browser says the app was added (Android and desktop). An iPhone never tells. */
export const INSTALL_ADDED_KEY = "easylean:a2hs:installed";

export type InstallPlace =
  | "iphone_safari" | "ipad_safari" | "ios_chrome" | "ios_browser" | "ios_in_app"
  | "android" | "samsung" | "android_in_app" | "desktop";

/** Pages opened inside another app. Many of them name Safari or Chrome too, so this is asked first. */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Barcelona|TikTok|musical_ly|BytedanceWebview|trill_|Snapchat|LinkedInApp|Pinterest|Twitter|MicroMessenger|\bLine\/|GSA\//i;
const OTHER_IOS_BROWSER = /FxiOS|EdgiOS|OPiOS|OPT\/|OPX\/|DuckDuckGo|Ddg\/|YaBrowser|Brave|Focus\/|UCBrowser|Aloha/i;

/** Which way to the Home Screen this browser has. The version of iOS is left out: Safari no longer reports the real one. */
export function installPlace(userAgent = "", platform = "", maxTouchPoints = 0): InstallPlace {
  if (/Android/i.test(userAgent)) {
    if (IN_APP.test(userAgent) || /; wv\)/.test(userAgent)) return "android_in_app";
    return /SamsungBrowser/i.test(userAgent) ? "samsung" : "android";
  }
  if (!isIosDevice(userAgent, platform, maxTouchPoints)) return "desktop";
  if (IN_APP.test(userAgent)) return "ios_in_app";
  if (/CriOS/i.test(userAgent)) return "ios_chrome";
  if (OTHER_IOS_BROWSER.test(userAgent)) return "ios_browser";
  // Safari says both. A page shown inside an app usually leaves one out.
  if (!/Version\/[\d.]+.*Safari\//.test(userAgent)) return "ios_in_app";
  return /iPhone|iPod/.test(userAgent) ? "iphone_safari" : "ipad_safari";
}

/** Where the card on Today has something to offer. Android needs the browser's own install question to be ready. */
export function installCardFits(place: InstallPlace, native: boolean): boolean {
  if (place === "desktop") return false;
  return place === "android" || place === "samsung" ? native : true;
}
