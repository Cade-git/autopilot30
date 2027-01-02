/**
 * What people agree to before anything is shared in a household. The words are Legal's (opt-in-copy.md) and go in here
 * exactly as written. Any change to them needs a new version. Until every text is filled in, nobody can invite or join.
 */
export const HOUSEHOLD_NOTICE_VERSION = "household-2026-12-30";
export const HOUSEHOLD_NOTICE = {
  /** For the cook, before their first invitation. */
  cookText: "",
  cookCheckbox: "",
  /** On the page an invitation opens. */
  joinText: "",
  joinCheckbox: "",
  /** Once, for people who already had an account when this shipped. They don't have to accept anything. */
  existingUsers: "",
};

export const householdSharingOpen = (): boolean =>
  [HOUSEHOLD_NOTICE.cookText, HOUSEHOLD_NOTICE.cookCheckbox, HOUSEHOLD_NOTICE.joinText, HOUSEHOLD_NOTICE.joinCheckbox].every((text) => text.trim().length > 0);

/** What is stored with the agreement: the text and the line at the box. */
export const noticeFor = (action: "invite" | "join"): string =>
  action === "invite" ? `${HOUSEHOLD_NOTICE.cookText}\n\n${HOUSEHOLD_NOTICE.cookCheckbox}` : `${HOUSEHOLD_NOTICE.joinText}\n\n${HOUSEHOLD_NOTICE.joinCheckbox}`;
