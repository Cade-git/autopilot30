/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", () => ({ useApp: () => ({ stopSaving() {} }) }));

import { SignInForm } from "@/components/account/SignInForm";
import { STORAGE_KEY } from "@/lib/config";
import { person } from "./foodState";

let root: Root;
const text = () => document.body.textContent ?? "";
const input = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const submit = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const fill = (el: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new window.Event("input", { bubbles: true }));
});
const show = (start: "signin" | "signup", google = false) =>
  act(async () => root.render(createElement(SignInForm, { next: null, google, googleFailed: false, legal: false, start })));

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("signing in right after the quiz", () => {
  const NOTE = "If this account already has a plan, we'll open that one, not the new one.";

  it("says which plan opens, only when a new one is waiting on this device", async () => {
    await show("signin");
    expect(text()).not.toContain(NOTE);
    await act(async () => root.unmount());

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(person()));
    root = createRoot(document.body);
    await show("signin");
    expect(text()).toContain(NOTE);
    await act(async () => [...document.querySelectorAll("button")].find((el) => el.textContent === "Create an account")!.click());
    expect(text()).not.toContain(NOTE);
  });

  it("says it on sign-up too when Google is offered, because Google also opens an account that exists", async () => {
    const SIGNUP_NOTE = "If your account already has a plan, we'll open that one.";
    await show("signup", true);
    expect(text()).not.toContain(SIGNUP_NOTE);
    await act(async () => root.unmount());

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(person()));
    root = createRoot(document.body);
    await show("signup", true);
    expect(text()).toContain(SIGNUP_NOTE);
    await show("signup", false);
    expect(text()).not.toContain(SIGNUP_NOTE);
  });
});

describe("a try that fails", () => {
  it("keeps the focus on the button, and sends one request however often it is tapped", async () => {
    let answer!: (res: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>((done) => { answer = done; }));
    vi.stubGlobal("fetch", fetch);
    await show("signin");
    await fill(input("email"), "sam@example.com");
    await fill(input("password"), "not-the-one");
    submit().focus();
    await act(async () => submit().click());
    expect(submit().textContent).toBe("One moment…");
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    expect(submit().disabled).toBe(false);
    await act(async () => submit().click());
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => answer(new Response(JSON.stringify({ error: "wrong_login" }), { status: 401 })));
    await vi.waitFor(() => expect(document.querySelector("[role=alert]")?.textContent).toContain("That email and password don't match."));
    expect(document.activeElement).toBe(submit());
    // The message is about the pair, so the email box alone is not marked.
    expect(input("email").getAttribute("aria-invalid")).toBeNull();
  });

  it("marks the email box and ties the message to it when the address is wrong", async () => {
    await show("signup");
    await act(async () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    await fill(input("email"), "x");
    await act(async () => submit().click());
    expect(document.activeElement).toBe(input("email"));
    expect(input("email").getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input("email").getAttribute("aria-describedby")!)?.textContent).toBe("Check your email address.");
  });

  it("says what is missing in the form's own words, and sends nothing", async () => {
    const fetch = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetch);
    await show("signin");
    expect(document.querySelector("form")!.noValidate).toBe(true);
    await act(async () => submit().click());
    expect(document.activeElement).toBe(input("email"));
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Check your email address.");

    await fill(input("email"), "sam@example.com");
    expect(document.querySelector("[role=alert]")).toBeNull();
    await act(async () => submit().click());
    expect(document.activeElement).toBe(input("password"));
    expect(input("email").getAttribute("aria-invalid")).toBeNull();
    expect(input("password").getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input("password").getAttribute("aria-describedby")!)?.textContent).toBe("Enter your password.");
    expect(fetch).not.toHaveBeenCalled();

    // An older password may be short. Only the server can say it is wrong.
    await fill(input("password"), "abc");
    expect(document.querySelector("[role=alert]")).toBeNull();
    await act(async () => submit().click());
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does the same for the email that gets a reset link", async () => {
    const fetch = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetch);
    await show("signin");
    await act(async () => [...document.querySelectorAll("button")].find((el) => el.textContent === "Forgot password?")!.click());
    await act(async () => submit().click());
    expect(document.activeElement).toBe(input("email"));
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Check your email address.");
    expect(fetch).not.toHaveBeenCalled();
  });
});
