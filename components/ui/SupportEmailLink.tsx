import { SUPPORT_EMAIL } from "@/lib/config";

/** The support address in running text. The tap area is 44px tall without pushing the lines apart. */
export function SupportEmailLink({ subject }: { subject?: string }) {
  return (
    <a
      href={`mailto:${SUPPORT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`}
      className="relative z-10 -my-3 inline-flex min-h-11 items-center align-middle font-semibold text-action"
    >
      {SUPPORT_EMAIL}
    </a>
  );
}
