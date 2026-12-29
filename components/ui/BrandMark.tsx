/** Crisp Minimal Feather badge used beside the EasyLean wordmark. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <img
      src="/icons/brand-mark-96.webp"
      alt=""
      width={28}
      height={28}
      decoding="async"
      fetchPriority="low"
      className={`shrink-0 rounded-[7px] ${className}`}
      aria-hidden
    />
  );
}
