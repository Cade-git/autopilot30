import { existsSync, readFileSync, readdirSync } from "node:fs";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPlace } from "@/lib/pwa";
import { A2HS_EVENTS_KEY, countA2hs } from "@/lib/ui/a2hsEvents";
import { expireOffer, NO_OFFERS, offerDue, offerEnded, offerLimit, offerSeen, parseOffers, RETRY_MS } from "@/lib/ui/a2hsState";
import { SPLASH_SCREENS } from "@/lib/ui/splash";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const DAY = 86_400_000, T = Date.UTC(2027, 0, 2);

describe("the two offers", () => {
  it("comes back once, six days after a dismissal, and then never by itself", () => {
    expect(offerDue(NO_OFFERS, null, T, 2)).toBe(true);
    const one = offerSeen(NO_OFFERS, "a", T);
    expect(offerSeen(one, "a", T + 5000)).toBe(one); // a reload is the same offer
    expect(offerDue(one, "a", T + DAY, 2)).toBe(true);
    const closed = offerEnded(one, "a", T + 60_000, 2, true);
    expect(closed).toMatchObject({ offers: 1, dismissals: 1, active: null, stopped: false, retryAt: T + 60_000 + RETRY_MS });
    expect(RETRY_MS).toBe(6 * DAY);
    expect(offerDue(closed, "a", T + 6 * DAY, 2)).toBe(false);
    expect(offerDue(closed, "b", T + 6 * DAY + 60_000, 2)).toBe(true);
    const twice = offerEnded(offerSeen(closed, "b", T + 7 * DAY), "b", T + 7 * DAY, 2, true);
    expect(twice).toMatchObject({ offers: 2, dismissals: 2, stopped: true });
    expect(offerDue(twice, "c", T + 400 * DAY, 2)).toBe(false);
  });
  it("counts an ignored offer from when it was seen, and stops after a second one", () => {
    const one = offerSeen(NO_OFFERS, "a", T);
    expect(offerDue(one, "b", T + 5 * DAY, 2)).toBe(false);
    expect(offerDue(one, "b", T + 6 * DAY, 2)).toBe(true);
    const two = offerSeen(expireOffer(one, "b", 2), "b", T + 6 * DAY);
    expect(two.offers).toBe(2);
    expect(offerDue(two, "b", T + 6 * DAY, 2)).toBe(true);
    expect(offerDue(two, "c", T + 40 * DAY, 2)).toBe(false);
  });
  it("treats Done like an answer, but not as a dismissal or an installation", () => {
    expect(offerEnded(offerSeen(NO_OFFERS, "a", T), "a", T, 2, false)).toMatchObject({ offers: 1, dismissals: 0, retryAt: T + RETRY_MS, stopped: false });
  });
  it("counts one that was closed before it was on screen for a second", () => {
    expect(offerEnded(NO_OFFERS, "a", T, 2, true)).toMatchObject({ offers: 1, dismissals: 1 });
  });
  it("gives whoever closed the old banner exactly one", () => {
    const limit = offerLimit(true);
    expect([limit, offerLimit(false)]).toEqual([1, 2]);
    expect(offerDue(NO_OFFERS, null, T, limit)).toBe(true);
    const closed = offerEnded(offerSeen(NO_OFFERS, "a", T), "a", T, limit, true);
    expect(offerDue(closed, "b", T + 60 * DAY, limit)).toBe(false);
    expect(offerDue(offerSeen(NO_OFFERS, "a", T), "b", T + 60 * DAY, limit)).toBe(false);
  });
  it("starts again from notes it can't read", () => {
    for (const saved of [null, "", "{", "[]", '{"v":2}', '"x"']) expect(parseOffers(saved)).toEqual(NO_OFFERS);
    expect(parseOffers('{"v":1,"offers":-3,"dismissals":"2","active":7,"retryAt":"x","stopped":"yes"}')).toEqual(NO_OFFERS);
    const one = offerSeen(NO_OFFERS, "a", T);
    expect(parseOffers(JSON.stringify(one))).toEqual(one);
  });
});

describe("which browser it is", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
  const android = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) ";
  it("sees apps that call themselves Safari before it believes them", () => {
    for (const app of ["Instagram 360.0", "musical_ly_38.0", "BytedanceWebview/d8a21c6", "TikTok 38", "trill_380", "[FBAN/FBIOS;FBAV/500]", "FB_IAB", "Snapchat/13", "[LinkedInApp]", "[Pinterest/iOS]", "Twitter for iPhone", "Line/15.0"])
      expect([app, installPlace(`${iphone}Version/26.1 Mobile/15E148 Safari/604.1 ${app}`)]).toEqual([app, "iphone_in_app"]);
    expect(installPlace(`${iphone}Mobile/15E148`)).toBe("iphone_in_app");
  });
  it("gives the steps to Safari on an iPhone only", () => {
    expect(installPlace(`${iphone}Version/17.2 Mobile/15E148 Safari/604.1`)).toBe("iphone_safari");
    expect(installPlace(`${iphone}Version/26.1 Mobile/15E148 Safari/604.1`)).toBe("iphone_safari");
    for (const other of ["CriOS/143.0", "FxiOS/140.0", "EdgiOS/143.0", "OPiOS/16.0", "DuckDuckGo/7"]) expect(installPlace(`${iphone}${other} Mobile/15E148 Safari/604.1`)).toBe("iphone_browser");
    expect(installPlace("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("ipad");
    expect(installPlace(`${android}Chrome/143.0 Mobile Safari/537.36`)).toBe("android");
    expect(installPlace(`${android}Version/4.0 Chrome/143.0 Mobile Safari/537.36 Instagram 360`)).toBe("android_in_app");
    expect(installPlace(`${android.replace("Pixel 9)", "Pixel 9; wv)")}Version/4.0 Chrome/143.0 Mobile Safari/537.36`)).toBe("android_in_app");
    expect(installPlace("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0 Safari/537.36", "Win32")).toBe("other");
  });
});

describe("the counts", () => {
  const local = new Map<string, string>(), session = new Map<string, string>();
  const area = (data: Map<string, string>) => ({ getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
  beforeEach(() => {
    local.clear();
    session.clear();
    vi.stubGlobal("localStorage", area(local));
    vi.stubGlobal("sessionStorage", area(session));
    vi.stubGlobal("window", { localStorage: area(local), sessionStorage: area(session), location: { pathname: "/today", search: "" } });
    vi.stubGlobal("navigator", {});
  });
  afterEach(() => vi.unstubAllGlobals());
  const counts = () => JSON.parse(local.get(A2HS_EVENTS_KEY) ?? "{}");

  it("holds numbers under known names only", () => {
    local.set(A2HS_EVENTS_KEY, '{"a2hs_shown|ios-safari|auto":2,"pat@example.com":4,"installed|in-app":"x"}');
    countA2hs("a2hs_shown", { platform: "ios-safari", entry: "auto" });
    countA2hs("a2hs_steps_viewed", { platform: "ios-safari", entry: "manual", step: 2 });
    countA2hs("installed", { platform: "android-chrome" });
    countA2hs("a2hs_shown", { platform: null, entry: "manual" });
    expect(counts()).toEqual({ "a2hs_shown|ios-safari|auto": 3, "a2hs_steps_viewed|ios-safari|manual|2": 1, "installed|android-chrome": 1 });
  });
  it("counts nothing in the demo or with Global Privacy Control", () => {
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    countA2hs("installed", { platform: "ios-safari" });
    vi.stubGlobal("navigator", {});
    session.set("autopilot30:demo", "1");
    countA2hs("installed", { platform: "ios-safari" });
    expect(counts()).toEqual({});
  });
  it("has nothing that could send them or put them on the account", () => {
    const files = ["lib/ui/a2hsEvents.ts", "lib/ui/a2hsState.ts", "lib/ui/deviceStore.ts", "lib/ui/useInstallPrompt.ts", "components/pwa/InstallProvider.tsx", ...readdirSync(new URL("../components/install", import.meta.url)).map((f) => `components/install/${f}`)];
    for (const file of files) expect([file, /fetch\(|sendBeacon|XMLHttpRequest|updateSettings|https?:\/\//.test(read(file))]).toEqual([file, false]);
  });
});

describe("the installed app", () => {
  it("starts on Today, keeps its identity and takes shared recipes", () => {
    const manifest = JSON.parse(read("public/manifest.json"));
    expect(manifest).toMatchObject({ id: "/today", start_url: "/today?source=homescreen", scope: "/", display: "standalone", orientation: "portrait", theme_color: "#f5f5f7", background_color: "#f5f5f7" });
    expect(manifest.share_target.action).toBe("/meals/import/share");
  });
  it("has a start picture of the right size for every phone listed, and no others", async () => {
    const files = readdirSync(new URL("../public/splash", import.meta.url));
    expect(files.length).toBe(SPLASH_SCREENS.length);
    await Promise.all(SPLASH_SCREENS.map(async ({ url }) => {
      const file = new URL(`../public${url}`, import.meta.url);
      expect([url, existsSync(file)]).toEqual([url, true]);
      const { width, height, hasAlpha } = await sharp(readFileSync(file)).metadata();
      expect([`/splash/apple-${width}x${height}.png`, hasAlpha]).toEqual([url, false]);
    }));
    for (const size of ["640x1136", "750x1334", "1242x2208", "1125x2436", "828x1792", "1242x2688", "1170x2532", "1284x2778", "1179x2556", "1290x2796", "1206x2622", "1260x2736", "1320x2868"]) expect(files).toContain(`apple-${size}.png`);
  });
  it("says exactly what was agreed", () => {
    const words = ["AddToHomeSheet.tsx", "InstallCard.tsx", "FirstLaunchWelcome.tsx"].map((f) => read(`components/install/${f}`)).join("\n").replace(/<\/?b>/g, "").replaceAll("<Dots />", "•••");
    for (const line of [
      "Your day’s plan is one tap away.", "Tap Share in Safari’s toolbar. If you don’t see it, tap •••, then Share.", "Toolbar hidden? Scroll up slightly to show it.",
      "Scroll down the Share menu and tap Add to Home Screen.", "Don’t see it? Look under View More.", "If you see Open as Web App, leave it on.", "Safari’s toolbar is usually at the bottom",
      "Open your browser menu and choose Install app or Add to Home screen.", "Got it", "Add it to your Home Screen and open your plan in one tap.", "You’re all set.", "Dismiss Home Screen suggestion", "Link copied",
    ]) expect(words).toContain(line);
  });
});
