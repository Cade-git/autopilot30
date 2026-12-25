import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({ title, sections }: { title: string; sections: [string, ReactNode][] }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-action">Back</Link>
      <h1 className="mb-8 mt-2 text-[32px] font-extrabold leading-tight">{title}</h1>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mb-7">
          <h2 className="mb-1 text-lg font-bold">{heading}</h2>
          <p className="leading-relaxed text-muted">{body}</p>
        </section>
      ))}
    </main>
  );
}
