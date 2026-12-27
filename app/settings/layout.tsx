import type { ReactNode } from "react";
import { SettingsStack } from "@/components/settings/SettingsStack";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsStack>{children}</SettingsStack>;
}
