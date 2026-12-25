import type { ReactNode } from "react";

/** Full width on phones; a centered 430px "phone" column on anything wider than 480px. */
export function AppFrame({ children }: { children: ReactNode }) {
  return <div className="phone-width min-h-dvh bg-canvas min-[481px]:shadow-phone">{children}</div>;
}
