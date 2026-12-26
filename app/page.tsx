import { Close } from "@/components/site/Close";
import { DriveThru } from "@/components/site/DriveThru";
import { Hero } from "@/components/site/Hero";
import { PlanProvider } from "@/components/site/PlanChoice";
import { SiteNav } from "@/components/site/SiteNav";
import { StallDemo } from "@/components/site/StallDemo";
import { SwapDemo } from "@/components/site/SwapDemo";
import { WholeJob } from "@/components/site/WholeJob";
import { business } from "@/lib/server/business";
import "@/components/site/site.css";

export default function LandingPage() {
  return (
    <PlanProvider>
      <div id="top" className="landing">
        <SiteNav />
        <main>
          <Hero />
          <WholeJob />
          <SwapDemo />
          <DriveThru />
          <StallDemo />
          <Close legal={business() !== null} />
        </main>
      </div>
    </PlanProvider>
  );
}
