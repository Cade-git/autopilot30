/** The last line of Progress's first card. The same for everybody, so the loading outline draws it too. */
export function PaceNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-micro text-muted ${className}`.trim()}>
      This tracks the plan you logged. Daily weight moves around, and results vary.
    </p>
  );
}
