import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readListMemory, rememberHide, rememberScroll, rememberWeek, saveListMemory } from "@/components/groceries/listMemory";

describe("the grocery list remembers Hide checked for the day", () => {
  const store = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }; };
  it("comes back on, through a scroll and a change of week, and is off again tomorrow", () => {
    const box = store();
    let memory = rememberHide(rememberWeek(null, "2027-01-03", 1), "2027-01-03", 1, true);
    memory = rememberScroll(rememberWeek(memory, "2027-01-03", 2), "2027-01-03", 2, 300);
    saveListMemory(box, memory);
    expect(readListMemory(box, "2027-01-03")).toEqual({ today: "2027-01-03", week: 2, scroll: { 2: 300 }, hide: true });
    expect(readListMemory(box, "2027-01-04")).toBeNull();
    expect(rememberWeek(memory, "2027-01-04", 2).hide).toBeUndefined();
    expect(rememberHide(memory, "2027-01-03", 2, false)).toEqual({ today: "2027-01-03", week: 2, scroll: { 2: 300 } });
  });
});

describe("the screen stays on while somebody is cooking or shopping", () => {
  const phone = { visible: "visible", locks: 0, asked: 0, refuse: false };
  let listeners: Record<string, (() => void)[]>;
  let release: (() => void) | undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    Object.assign(phone, { visible: "visible", locks: 0, asked: 0, refuse: false });
    listeners = {};
    const target = {
      addEventListener: (type: string, f: () => void) => { (listeners[type] ??= []).push(f); },
      removeEventListener: (type: string, f: () => void) => { listeners[type] = (listeners[type] ?? []).filter((x) => x !== f); },
    };
    vi.stubGlobal("window", { ...target, setTimeout, clearTimeout });
    vi.stubGlobal("document", { ...target, get visibilityState() { return phone.visible; } });
    vi.stubGlobal("navigator", { wakeLock: { request: async () => {
      phone.asked++;
      if (phone.refuse) throw new Error("low battery");
      phone.locks++;
      let on = true;
      const gone: (() => void)[] = [];
      release = () => { if (on) { on = false; phone.locks--; gone.forEach((f) => f()); } };
      return { addEventListener: (_: string, f: () => void) => gone.push(f), release: async () => release?.() };
    } } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const fire = (type: string) => (listeners[type] ?? []).forEach((f) => f());

  it("holds one lock for any number of open recipes, and lets go with the last", async () => {
    const { keepAwake } = await import("@/lib/ui/useAwake");
    const [a, b] = [keepAwake(), keepAwake()];
    await settle();
    expect(phone).toMatchObject({ locks: 1, asked: 1 });
    a(); a();
    await settle();
    expect(phone.locks).toBe(1);
    b();
    await settle();
    expect(phone.locks).toBe(0);
    expect(Object.values(listeners).flat()).toEqual([]);
  });

  it("lets go when nobody has touched the screen for half an hour, and a touch brings it back", async () => {
    const { AWAKE_MS, keepAwake } = await import("@/lib/ui/useAwake");
    const stop = keepAwake();
    await vi.advanceTimersByTimeAsync(AWAKE_MS - 1000);
    fire("pointerdown");
    await vi.advanceTimersByTimeAsync(AWAKE_MS - 1000);
    expect(phone.locks).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(phone.locks).toBe(0);
    fire("scroll");
    await settle();
    expect(phone.locks).toBe(1);
    stop();
  });

  it("asks again when the app is back in front, after the phone let go", async () => {
    const { keepAwake } = await import("@/lib/ui/useAwake");
    const stop = keepAwake();
    await settle();
    phone.visible = "hidden";
    release!();
    fire("visibilitychange");
    await settle();
    expect(phone.locks).toBe(0);
    phone.visible = "visible";
    fire("visibilitychange");
    await settle();
    expect(phone.locks).toBe(1);
    stop();
  });

  it("does not leave the screen on when the recipe is closed before the phone has answered", async () => {
    const { keepAwake } = await import("@/lib/ui/useAwake");
    keepAwake()();
    await settle();
    expect(phone.locks).toBe(0);
  });

  it("is quiet where the phone refuses or cannot", async () => {
    const { keepAwake } = await import("@/lib/ui/useAwake");
    phone.refuse = true;
    const stop = keepAwake();
    await settle();
    expect(phone.locks).toBe(0);
    stop();
    vi.stubGlobal("navigator", {});
    keepAwake()();
    await settle();
  });
});
