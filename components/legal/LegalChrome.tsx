import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { GET_STARTED_PATH, SIGN_IN_PATH } from "@/lib/clickwrap";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/config";

/** Header and footer shared by /terms, /privacy, /refunds, and /consumer-health-data. */
export function LegalChrome({ children }: { children: ReactNode }) {
  return (
    <div className="legal-site">
      <header className="legal-site-header">
        <div className="legal-site-header-inner">
          <div className="legal-site-header-start">
            <Link href="/" className="legal-site-back" aria-label="Back">
              <ChevronLeft size={20} aria-hidden />
              <span className="legal-site-back-label">Back</span>
            </Link>
            <Link href="/" className="legal-site-brand">
              <BrandMark className="size-7 shrink-0" />
              <span>{APP_NAME}</span>
            </Link>
          </div>
          <nav aria-label="Site" className="legal-site-header-end">
            <Link href={SIGN_IN_PATH} className="legal-site-login">
              Log in
            </Link>
            <Link href={GET_STARTED_PATH} className="legal-site-cta">
              Get Started
            </Link>
          </nav>
        </div>
      </header>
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
