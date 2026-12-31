import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/config";

/** The page itself runs in the browser, where Next does not read a title. */
export const metadata = { title: `Import recipe: ${APP_NAME}` };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
