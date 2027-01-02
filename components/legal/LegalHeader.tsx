"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { useSignedIn } from "@/components/site/SignedIn";
import { BrandMark } from "@/components/ui/BrandMark";
import { GET_STARTED_PATH, SIGN_IN_PATH } from "@/lib/clickwrap";
import { APP_NAME } from "@/lib/config";
import { goBackOnSite } from "@/lib/ui/goBackOnSite";

export function LegalHeader() {
  const signedIn = useSignedIn();
  const back = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (goBackOnSite()) event.preventDefault();
  };
  return (
    <header className="legal-site-header">
      <div className="legal-site-header-inner">
        <div className="legal-site-header-start">
          <Link href="/" onClick={back} className="legal-site-back" aria-label="Back">
            <ChevronLeft size={20} aria-hidden />
            <span className="legal-site-back-label">Back</span>
          </Link>
          <Link href="/" className="legal-site-brand">
            <BrandMark className="size-7 shrink-0" />
            <span>{APP_NAME}</span>
          </Link>
        </div>
        {signedIn ? (
          // Somebody who is signed in gets the way to their plan here, the same link as on the home page.
          <nav aria-label="Site" className="legal-site-header-end">
            <Link href="/today" className="legal-site-cta">
              Open my plan
            </Link>
          </nav>
        ) : (
          <nav aria-label="Site" className="legal-site-header-end">
            <Link href={SIGN_IN_PATH} className="legal-site-login">
              Log in
            </Link>
            <Link href={GET_STARTED_PATH} className="legal-site-cta">
              Get Started
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
