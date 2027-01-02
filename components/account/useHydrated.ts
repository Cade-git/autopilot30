import { useSyncExternalStore } from "react";

const never = () => () => {};
/**
 * False in the page the server sends, true once the app is running. A form's button only becomes a submit button then,
 * so a tap before the app is ready can never send the fields the browser's own way.
 */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false);
