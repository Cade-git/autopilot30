import { redirect } from "next/navigation";
import { Close } from "@/components/site/Close";
import { DriveThru } from "@/components/site/DriveThru";
import { FilmingExit } from "@/components/site/FilmingExit";
import { Hero } from "@/components/site/Hero";
import { PlanProvider } from "@/components/site/PlanChoice";
import { Problem } from "@/components/site/Problem";
import { SiteNav } from "@/components/site/SiteNav";
import { StallDemo } from "@/components/site/StallDemo";
import { SwapDemo } from "@/components/site/SwapDemo";
import { WholeJob } from "@/components/site/WholeJob";
import { business } from "@/lib/server/business";
import "@/components/site/site.css";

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
          <WholeJob />
          <SwapDemo />
          <DriveThru />
          <StallDemo />
          <Close legal={business() !== null} />
        </main>
        <SiteNav />
      </div>
    </PlanProvider>
  );
}
