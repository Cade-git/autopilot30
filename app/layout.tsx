import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { ReviewPromptHost } from "@/components/review/ReviewPromptHost";
import { InstallProvider } from "@/components/pwa/InstallProvider";
import { ReminderUpkeep } from "@/components/pwa/ReminderUpkeep";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { FunnelEvents } from "@/components/analytics/FunnelEvents";
import { ToastProvider } from "@/components/ui/Toast";
import { APP_NAME, APP_TAGLINE, SITE_URL } from "@/lib/config";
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
  return (
    <html lang="en" className={`${dmSans.variable} ${fraunces.variable}`}>
      <body>
        <AppProvider>
          <InstallProvider>
            <ToastProvider>
              <FunnelEvents />
              <ReminderUpkeep />
              {children}
              <BottomNav />
              <ReviewPromptHost />
            </ToastProvider>
          </InstallProvider>
        </AppProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
