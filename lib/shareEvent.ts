/** Opens the share sheet from elsewhere on Today. The sheet belongs to the button in the top bar. */
export const OPEN_SHARE_EVENT = "easylean:share-today";

export const openShareToday = () => void window.dispatchEvent(new Event(OPEN_SHARE_EVENT));
