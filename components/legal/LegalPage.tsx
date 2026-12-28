import type { ReactNode } from "react";
import { LegalChrome } from "./LegalChrome";
import { parseLegalMarkdown, renderBlocks, renderInline } from "./markdown";
import "./legal-document.css";

export type LegalSection = {
  id: string;
  heading: string;
  body: ReactNode;
};

export type LegalDocumentProps = {
  title: string;
  effectiveDate?: string;
  updated?: string;
  intro?: ReactNode;
  sections: LegalSection[];
};

/** Continuous legal document: title, dates, optional contents, numbered sections. */
export function LegalPage({ title, effectiveDate, updated, intro, sections }: LegalDocumentProps) {
  return (
    <LegalChrome>
      <main className="legal-document">
        <article>
          <h1>{title}</h1>
          {(effectiveDate || updated) && (
            <div className="legal-document-dates">
              {effectiveDate && <p className="legal-document-date">Effective Date: {effectiveDate}</p>}
              {updated && <p className="legal-document-date">Last Updated: {updated}</p>}
            </div>
          )}
          {intro && <div className="legal-document-body legal-document-intro">{intro}</div>}
          {sections.length > 0 && (
            <nav className="legal-document-toc" aria-label="Contents">
              <p className="legal-document-toc-label">Contents</p>
              <ol>
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>{section.heading}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          {sections.map((section) => (
            <section key={section.id} id={section.id}>
              <h2>{section.heading}</h2>
              <div className="legal-document-body">{section.body}</div>
            </section>
          ))}
        </article>
      </main>
    </LegalChrome>
  );
}

export function LegalMarkdownPage({ source }: { source: string }) {
  const doc = parseLegalMarkdown(source);
  return (
    <LegalPage
      title={doc.title}
      effectiveDate={doc.effectiveDate}
      updated={doc.updated}
      intro={renderBlocks(doc.intro)}
      sections={doc.sections.map((section) => ({
        id: section.id,
        heading: section.heading,
        body: renderBlocks(section.blocks),
      }))}
    />
  );
}

export function LegalText({ children }: { children: string }) {
  return <p>{renderInline(children)}</p>;
}
