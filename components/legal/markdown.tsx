import type { ReactNode } from "react";

export type LegalBlock =
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "h3"; text: string };

export type ParsedLegalDocument = {
  title: string;
  effectiveDate: string;
  updated: string;
  intro: LegalBlock[];
  sections: { id: string; heading: string; blocks: LegalBlock[] }[];
};

const EMAIL = "support@easylean.app";
const SITE_URLS: [string, string][] = [
  ["https://easylean.app/consumer-health-data", "/consumer-health-data"],
  ["https://easylean.app/privacy", "/privacy"],
  ["https://easylean.app/refunds", "/refunds"],
  ["https://easylean.app/terms", "/terms"],
  ["https://easylean.app", "/"],
];

function slug(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function pushParagraph(blocks: LegalBlock[], lines: string[]) {
  const text = lines.join(" ").trim();
  if (text) blocks.push({ type: "p", text });
  lines.length = 0;
}

/** Parse the small markdown subset used by the legal documents. */
export function parseLegalMarkdown(source: string): ParsedLegalDocument {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let title = "";
  let effectiveDate = "";
  let updated = "";
  const intro: LegalBlock[] = [];
  const sections: ParsedLegalDocument["sections"] = [];
  let current: ParsedLegalDocument["sections"][number] | null = null;
  let paragraph: string[] = [];
  let list: string[] | null = null;

  const blocks = () => (current ? current.blocks : intro);

  const flush = () => {
    if (list) {
      if (list.length) blocks().push({ type: "ul", items: list });
      list = null;
    }
    pushParagraph(blocks(), paragraph);
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    if (line.startsWith("# ")) {
      flush();
      title = line.slice(2).trim();
      continue;
    }
    if (line.startsWith("## ")) {
      flush();
      const heading = line.slice(3).trim();
      current = { id: slug(heading), heading, blocks: [] };
      sections.push(current);
      continue;
    }
    if (line.startsWith("Effective Date:")) {
      flush();
      effectiveDate = line.slice("Effective Date:".length).trim();
      continue;
    }
    if (line.startsWith("Last Updated:")) {
      flush();
      updated = line.slice("Last Updated:".length).trim();
      continue;
    }
    if (line.startsWith("- ")) {
      pushParagraph(blocks(), paragraph);
      if (!list) list = [];
      list.push(line.slice(2).trim());
      continue;
    }
    if (list && /^\s+\S/.test(raw)) {
      list[list.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (list) {
      blocks().push({ type: "ul", items: list });
      list = null;
    }
    paragraph.push(line.trim());
  }
  flush();

  return { title, effectiveDate, updated, intro, sections };
}

function linkFor(href: string, label: string, key: string): ReactNode {
  const internal = SITE_URLS.find(([url]) => url === href)?.[1];
  if (internal) {
    return (
      <a key={key} href={internal}>
        {label}
      </a>
    );
  }
  if (href.startsWith("mailto:") || href.startsWith("http")) {
    const external = href.startsWith("http");
    return (
      <a key={key} href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {label}
      </a>
    );
  }
  return label;
}

/** Inline markdown: **bold**, `code`, easylean.app URLs, and the support email. */
export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|https:\/\/easylean\.app(?:\/[a-z-]+)?|support@easylean\.app)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `i${i++}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token === EMAIL) {
      nodes.push(linkFor(`mailto:${EMAIL}`, EMAIL, key));
    } else {
      nodes.push(linkFor(token, token, key));
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function renderBlocks(blocks: LegalBlock[]): ReactNode {
  return blocks.map((block, index) => {
    if (block.type === "ul") {
      return (
        <ul key={index}>
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    }
    if (block.type === "h3") return <h3 key={index}>{renderInline(block.text)}</h3>;
    return <p key={index}>{renderInline(block.text)}</p>;
  });
}
