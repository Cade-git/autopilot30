"use client";

import { Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { installBannerCopy, isIosDevice } from "@/lib/pwa";
import { useInstall } from "./InstallProvider";

export function InstallBanner({ onDismiss }: { onDismiss: () => void }) {
  const { installed, openGuide } = useInstall();
  const [ios, setIos] = useState(false);
  useEffect(() => {
    setIos(isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints));
  }, []);
  if (installed) return null;
  return (
    <div className="surface-card flex items-center rounded-card pl-4">
      <button type="button" onClick={openGuide} className="flex min-h-14 flex-1 items-center gap-3 text-left text-sm font-medium">
        <Smartphone size={20} className="shrink-0 text-brand" aria-hidden />
        {installBannerCopy(ios, APP_NAME)}
      </button>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid size-11 place-items-center text-muted">
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}
