import { fetchAccess } from "./api";
import { claimDevice, deviceOwner, hasKeptCopies, hideUntilKnown } from "./deviceOwner";
import { stopRemindersHere } from "./pushDevice";
import { forgetShared } from "./savedPages";

/**
 * Right after a sign-in on this page, before it goes: a copy of somebody else's account on this phone must be gone before
 * the next page can draw it. `stopSaving` is the store's: this page still holds that copy in memory and saves once more as
 * it closes, which would put it back over what the person signing in had waiting here.
 */
export async function handOverDevice(stopSaving: () => void): Promise<void> {
  if (!deviceOwner() && !hasKeptCopies()) return;
  const theirs = !!deviceOwner();
  const who = (await fetchAccess())?.user;
  if (!who) return hideUntilKnown(); // The next page asks again, and shows nothing of this copy until it knows.
  if (claimDevice(who) === "same") return;
  stopSaving();
  // Their reminders name their meals: the browser lets go of them along with their copy.
  if (theirs) await Promise.all([stopRemindersHere(false), forgetShared()]);
}
