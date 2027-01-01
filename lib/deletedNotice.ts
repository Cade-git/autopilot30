/** Set for this tab only after a wipe (lib/wipeDevice.ts), so the landing page can say what happened. */
export const DELETED_NOTICE_KEY = "easylean:account-deleted";

/** True once after a wipe. */
export function takeDeletedNotice(storage: Pick<Storage, "getItem" | "removeItem">): boolean {
  try {
    if (storage.getItem(DELETED_NOTICE_KEY) !== "1") return false;
    storage.removeItem(DELETED_NOTICE_KEY);
    return true;
  } catch {
    return false;
  }
}
