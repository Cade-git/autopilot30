import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { headers } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { UpdateBanner } from "@/components/UpdateBanner";
import { ReviewPromptHost } from "@/components/review/ReviewPromptHost";
import { RefCapture } from "@/components/share/RefCapture";
import { InstallProvider } from "@/components/pwa/InstallProvider";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { ToastProvider } from "@/components/ui/Toast";
import { APP_NAME, APP_TAGLINE, SITE_URL } from "@/lib/config";
import { REF_HEAD_CAPTURE_SCRIPT } from "@/lib/refHeadCapture";
import { AppProvider } from "@/lib/store";
import "./globals.css";
import "@/components/ui/glass.css";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm", axes: ["opsz"] });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${APP_NAME}: ${APP_TAGLINE}`,
  description: "No macro counting. No gym required. Just follow the screen for 30 days.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  openGraph: {
    title: `${APP_NAME}: ${APP_TAGLINE}`,
    description: "No macro counting. No gym required. Just follow the screen for 30 days.",
    url: SITE_URL,
    siteName: APP_NAME,
    type: "website",
  },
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
  return (
    <html lang="en" className={`${dmSans.variable} ${fraunces.variable}`}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: REF_HEAD_CAPTURE_SCRIPT }} />
      </head>
      <body>
        <AppProvider>
          <InstallProvider>
            <ToastProvider>
              <RefCapture />
              {children}
              <BottomNav />
              <UpdateBanner />
              <ReviewPromptHost />
            </ToastProvider>
          </InstallProvider>
        </AppProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
