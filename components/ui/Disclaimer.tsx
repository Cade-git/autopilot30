import { APP_NAME } from "@/lib/config";

export function Disclaimer() {
  return (
    <p className="text-xs leading-relaxed text-muted">
      {APP_NAME} provides general wellness information and estimates only. It is not medical advice. Talk to a doctor
      before starting a new diet or exercise routine, especially if you are pregnant, under 18, or have a medical condition.
    </p>
  );
}
