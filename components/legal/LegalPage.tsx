import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({ title, sections }: { title: string; sections: [string, ReactNode][] }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <Link
        href="/"
        className="-ml-2 inline-flex min-h-11 min-w-11 items-center gap-0.5 px-2 font-semibold text-action"
      >
        <ChevronLeft size={20} aria-hidden />
        Back
      </Link>
      <h1 className="mb-8 mt-2 font-serif text-[32px] font-medium leading-tight tracking-[-0.04em]">{title}</h1>
      {sections.map(([heading, body]) => (
        <section key={heading} className="surface-card mb-4 rounded-card p-5">
          <h2 className="mb-1 text-lg font-semibold tracking-[-0.02em]">{heading}</h2>
          <div className="leading-relaxed text-muted">{body}</div>
        </section>
      ))}
    </main>
  );
}
