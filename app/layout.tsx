import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Insights } from "@/components/insights/lazy";
import { RouteProviders } from "@/components/layout/RouteProviders";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { SignedInProvider } from "@/components/site/SignedIn";
import { APP_NAME, APP_TAGLINE, SITE_DESCRIPTION, SITE_URL } from "@/lib/config";
import { SPLASH_SCREENS } from "@/lib/data/splash";
import { REF_HEAD_CAPTURE_SCRIPT } from "@/lib/refHeadCapture";
import { hasSessionCookie } from "@/lib/server/supabase";
import { EARLY_SCRIPT } from "@/lib/ui/early";
import { OPENING_SCRIPT } from "@/lib/ui/openingScript";
import "./globals.css";
import "@/components/ui/glass.css";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm", axes: ["opsz"] });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${APP_NAME}: ${APP_TAGLINE}`,
  description: SITE_DESCRIPTION,
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default", startupImage: SPLASH_SCREENS },
  // Title and description come from each page, the picture from opengraph-image.png.
  openGraph: { url: "./", siteName: APP_NAME, type: "website" },
  twitter: { card: "summary_large_image" },
  // Next only emits the newer "mobile-web-app-capable"; older iOS needs this one.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F5F5F7",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // pages are built per request so each gets its own script code (see proxy.ts)
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const signedIn = hasSessionCookie((await cookies()).getAll().map((cookie) => cookie.name));
  return (
    <html lang="en" className={`${dmSans.variable} ${fraunces.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: REF_HEAD_CAPTURE_SCRIPT }} />
        {signedIn && <script nonce={nonce} dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT + OPENING_SCRIPT }} />}
      </head>
      <body>
        <SignedInProvider value={signedIn}>
          <RouteProviders>{children}</RouteProviders>
          <Insights />
        </SignedInProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
