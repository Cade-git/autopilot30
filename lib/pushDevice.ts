type Subscription = { endpoint: string; unsubscribe(): Promise<boolean> };
type Registration = {
  pushManager?: { getSubscription(): Promise<Subscription | null> };
  getNotifications?: () => Promise<{ close(): void }[]>;
};

export interface PushDeviceDeps {
  registration: () => Promise<Registration | null | undefined>;
  /** Tells the account to forget one device. Must name the device: without one the server is not asked at all. */
  forget: (endpoint: string) => Promise<unknown>;
  timeoutMs?: number;
}

const browserDeps = (): PushDeviceDeps => ({
  registration: async () =>
    typeof navigator === "undefined" || !("serviceWorker" in navigator) ? null : await navigator.serviceWorker.getRegistration(),
  forget: (endpoint) =>
    fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
      keepalive: true,
    }),
});

/** The address reminders are sent to on this device, or null. Bounded, so nothing ever waits on a slow browser. */
export async function thisDeviceEndpoint(deps: Pick<PushDeviceDeps, "registration" | "timeoutMs"> = browserDeps()): Promise<string | null> {
  const found = (async () => (await (await deps.registration())?.pushManager?.getSubscription())?.endpoint || null)().catch(() => null);
  return Promise.race([found, new Promise<null>((done) => setTimeout(() => done(null), deps.timeoutMs ?? 1_500))]);
}

/**
 * Stops reminders on this device: the account forgets it, the browser drops its subscription, and reminders
 * already on the lock screen go. `tellAccount` only while the person is still signed in. When it is somebody
 * else's subscription that was left behind, the browser's side is dropped and the push service reports it gone.
 *
 * Best effort and bounded: signing out never waits on a slow browser service.
 */
export async function stopRemindersHere(tellAccount: boolean, deps: PushDeviceDeps = browserDeps()): Promise<void> {
  const work = (async () => {
    const registration = await deps.registration();
    if (!registration) return;
    const subscription = await registration.pushManager?.getSubscription();
    if (subscription) {
      // Only ever this device. Other phones of the same person keep their reminders.
      if (tellAccount && subscription.endpoint) await deps.forget(subscription.endpoint).catch(() => undefined);
      await subscription.unsubscribe().catch(() => false);
    }
    for (const shown of (await registration.getNotifications?.().catch(() => [])) ?? []) shown.close();
  })().catch(() => undefined);
  await Promise.race([work, new Promise((done) => setTimeout(done, deps.timeoutMs ?? 2_000))]);
}
