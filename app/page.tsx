import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Close } from "@/components/site/Close";
import { FilmingExit } from "@/components/site/FilmingExit";
import { Hero } from "@/components/site/Hero";
import { PlanProvider } from "@/components/site/PlanChoice";
import { Problem } from "@/components/site/Problem";
import { SiteNav } from "@/components/site/SiteNav";
import { Solution } from "@/components/site/Solution";
import { APP_NAME, APP_TAGLINE, SITE_URL } from "@/lib/config";
import { business } from "@/lib/server/business";
import "@/components/site/site.css";

const DESCRIPTION = "Tracking food burns people out. EasyLean plans the best meals for your goal, and you just follow along. No gym required.";

export const metadata: Metadata = {
  description: DESCRIPTION,
  openGraph: { title: `${APP_NAME}: ${APP_TAGLINE}`, description: DESCRIPTION, url: SITE_URL, siteName: APP_NAME, type: "website" },
};

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  if (params.film === "1") redirect("/today?film=1");
  // /demo is team-only. A public ?demo=1 visit never opens it.
  return (
    <PlanProvider>
      <div className="landing">
        <div id="top" />
        <FilmingExit />
        <main>
          <Hero />
          <Problem />
          <Solution />
          <Close legal={business() !== null} />
        </main>
        <SiteNav />
      </div>
    </PlanProvider>
  );
}
