/** The push services browsers use. Our server sends to the address a device gives, so anything else is refused. */
const HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"];

export function isPushAddress(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      (HOSTS.includes(url.hostname) || url.hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}
