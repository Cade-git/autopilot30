"use client";

import { createContext, useContext, type ReactNode } from "react";

const SignedIn = createContext(false);

/** Whether this browser had a sign-in when the page was sent. Good enough for which links to show, never for access. */
export function SignedInProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <SignedIn value={value}>{children}</SignedIn>;
}

export const useSignedIn = () => useContext(SignedIn);
