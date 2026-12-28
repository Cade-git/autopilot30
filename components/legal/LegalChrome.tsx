import Link from "next/link";
import type { ReactNode } from "react";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { GET_STARTED_PATH, SIGN_IN_PATH } from "@/lib/clickwrap";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/config";

/** Plain header and footer for the legal document pages. */
export function LegalChrome({ children }: { children: ReactNode }) {
  return (
    <div className="legal-site">
      <header className="legal-site-header">
        <div className="legal-site-header-inner">
          <div className="legal-site-header-start">
            <Link href="/" className="legal-site-back">
              Back
            </Link>
            <Link href="/" className="legal-site-wordmark">
              {APP_NAME}
            </Link>
          </div>
          <nav aria-label="Site" className="legal-site-header-end">
            <Link href={SIGN_IN_PATH} className="legal-site-nav-link">
              Log in
            </Link>
            <Link href={GET_STARTED_PATH} className="legal-site-nav-link">
              Get Started
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="legal-site-footer">
        <div className="legal-site-footer-inner">
          <p className="legal-site-copy">© 2026 {APP_NAME}</p>
          <nav aria-label="Legal" className="legal-site-footer-links">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/refunds">Refunds</Link>
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </nav>
          <Disclaimer />
        </div>
      </footer>
    </div>
  );
}
