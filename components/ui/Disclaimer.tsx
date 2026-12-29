import { APP_NAME, ELIGIBILITY_NOTE } from "@/lib/config";

/** `adults` is off where the 18+ line already stands right above it. */
export function Disclaimer({ adults = true }: { adults?: boolean } = {}) {
  return (
    <p className="text-sm leading-relaxed text-muted">
      {adults ? `${ELIGIBILITY_NOTE}, and not` : "Not"} for anyone already below a healthy weight for their height. {APP_NAME} provides general wellness information and estimates only. It is not medical advice,
      and results are not guaranteed. Talk to a doctor before starting a new diet or exercise routine, especially if you are
      pregnant or breastfeeding, have a medical condition, take medicine, or have had an eating disorder.
    </p>
  );
}
