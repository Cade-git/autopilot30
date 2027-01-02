import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/config";
import { LegalHeader } from "./LegalHeader";

/** Header and footer shared by /terms, /privacy, /refunds, /consumer-health-data, and /support. */
export function LegalChrome({ children }: { children: ReactNode }) {
  return (
    <div className="legal-site">
      <LegalHeader />
      {children}
      <footer className="legal-site-footer">
        <div className="legal-site-footer-inner">
          <p className="legal-site-brand legal-site-footer-brand">
            <BrandMark className="size-7 shrink-0" />
            <span>{APP_NAME}</span>
          </p>
          <nav aria-label="Legal" className="legal-site-footer-links">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/refunds">Refunds</Link>
            <Link href="/consumer-health-data">Consumer Health Data Privacy Policy</Link>
            <Link href="/support">Support</Link>
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </nav>
          <p className="legal-site-copy">© 2026 {APP_NAME}</p>
          <div className="legal-site-disclaimer">
            <Disclaimer />
          </div>
        </div>
      </footer>
    </div>
  );
}
