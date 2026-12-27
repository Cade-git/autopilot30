"use client";

import {
  Activity,
  Bell,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flag,
  Footprints,
  Heart,
  Mail,
  RefreshCw,
  Scale,
  Shield,
  Sparkles,
  Star,
  Target,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

const ICONS: Record<string, LucideIcon> = {
  weight: Scale,
  goal: Target,
  pace: Activity,
  steps: Footprints,
  calories: Flag,
  adapt: Sparkles,
  diet: Utensils,
  meals: Utensils,
  likes: Heart,
  reminders: Bell,
  water: Droplets,
  workout: Dumbbell,
  plan: Star,
  refunds: Shield,
  support: Mail,
  rate: Star,
  terms: Shield,
  privacy: Shield,
  sync: RefreshCw,
  invite: Heart,
};

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <p className="mb-2 px-4 text-[13px] font-semibold text-muted">{title}</p>
      <div className="divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-surface">{children}</div>
    </section>
  );
}

export function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-surface">{children}</div>;
}

export function SettingsRow({
  icon,
  label,
  value,
  href,
  onClick,
  destructive,
  chevron = true,
  subtext,
}: {
  icon: string;
  label: string;
  value?: string;
  href?: string | null;
  onClick?: () => void;
  destructive?: boolean;
  chevron?: boolean;
  subtext?: string;
}) {
  const Icon = ICONS[icon] ?? Sparkles;
  const inner = (
    <>
      <span className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-pale text-accent" aria-hidden>
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[16px] font-medium ${destructive ? "text-[#ff3b30]" : "text-ink"}`}>{label}</span>
        {subtext && <span className="mt-0.5 block text-[13px] text-muted">{subtext}</span>}
      </span>
      {value && <span className="max-w-[42%] truncate text-[15px] text-muted">{value}</span>}
      {chevron && href !== null && <ChevronRight size={18} className="shrink-0 text-[#c7c7cc]" aria-hidden />}
    </>
  );
  const className =
    "flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left active:bg-inset";
  if (href?.startsWith("mailto:")) {
    return (
      <a href={href} className={className}>
        {inner}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={className}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick}>
        {inner}
      </button>
    );
  }
  return <div className={className}>{inner}</div>;
}
