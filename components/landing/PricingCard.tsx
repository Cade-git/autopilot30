import { Card } from "@/components/ui/Card";
import { APP_NAME, APP_TAGLINE, PRICE_USD } from "@/lib/config";
import { Ctas } from "./Ctas";

export function PricingCard() {
  return (
    <section className="px-4">
      <Card className="border-2 !border-brand p-5">
        <h2 className="card-title">{APP_NAME} — {APP_TAGLINE}</h2>
        <p className="mb-5 mt-2 flex items-baseline gap-2">
          <span className="text-5xl font-extrabold tracking-tight">${PRICE_USD}</span>
          <span className="text-muted">one-time</span>
        </p>
        <Ctas />
      </Card>
    </section>
  );
}
