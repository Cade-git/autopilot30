import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Close } from "@/components/site/Close";
import { FilmingExit } from "@/components/site/FilmingExit";
import { Hero } from "@/components/site/Hero";
import { PlanProvider } from "@/components/site/PlanChoice";
import { Problem } from "@/components/site/Problem";
import { SiteNav } from "@/components/site/SiteNav";
import { Solution } from "@/components/site/Solution";
import { business } from "@/lib/server/business";
import "@/components/site/site.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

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
        {/* First, so the keyboard and a screen reader meet the bar where the eye does. */}
        <SiteNav />
        <main>
          <Hero />
          <Problem />
          <Solution />
          <Close legal={business() !== null} />
        </main>
      </div>
    </PlanProvider>
  );
}
