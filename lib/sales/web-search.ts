/**
 * Sales → Search the web: the plain parts, kept apart from the Claude call so
 * they can be tested without it (npm run test:sales).
 *
 *  - parseReport: Claude's final list ("Name: … Source: …" blocks) → businesses.
 *    Parsed here rather than by a second Claude call: no extra cost or wait.
 *  - Seen: the pages Claude's searches and fetches really returned, and the
 *    page text we can read, so each business can be checked against them.
 *    Search results arrive encrypted, so an email is only "seen" when it is in
 *    text we can read: a fetched page, a cited passage, or filter output.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { CATEGORIES, type Category } from "./shared";

export type ReportedBusiness = { name: string; category: Category; email: string; phone: string; address: string; source: string };

type Key = keyof ReportedBusiness;

const LABELS: Record<string, Key> = {
  name: "name",
  business: "name",
  "business name": "name",
  category: "category",
  email: "email",
  "e-mail": "email",
  "email address": "email",
  phone: "phone",
  "phone number": "phone",
  mobile: "phone",
  address: "address",
  location: "address",
  source: "source",
  "source url": "source",
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

/** "Food & cafe", "dental" → the matching category; anything else is Other. */
export function matchCategory(v: string): Category {
  const f = fold(v);
  if (!f) return "Other";
  return CATEGORIES.find((c) => fold(c) === f) ?? CATEGORIES.find((c) => fold(c).startsWith(f)) ?? "Other";
}

const EMPTY = /^(none|n\/?a|nil|unknown|not (found|listed|available|published|shown|seen)|no (email|phone|address)( found| listed)?|-+|—|–)\.?$/i;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const URL_RE = /https?:\/\/[^\s<>()[\]"'`]+/i;

function clean(v: string): string {
  const s = v.replace(/\*\*|__|`/g, "").trim();
  return EMPTY.test(s) ? "" : s;
}

/**
 * Claude's list, one block per business:
 *   Name: … / Category: … / Email: … / Phone: … / Address: … / Source: …
 * Tolerates markdown bullets, numbering and bold labels. A Name line starts a
 * new business; lines before the first Name are ignored.
 */
export function parseReport(text: string): ReportedBusiness[] {
  const out: ReportedBusiness[] = [];
  let cur: ReportedBusiness | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\*\*|__/g, "").replace(/^[\s>*•#-]*(\d+[.)]\s*)?/, "");
    const m = /^([A-Za-z][A-Za-z -]{0,20}?)\s*:\s*(.*)$/.exec(line);
    const key = m ? LABELS[m[1].trim().toLowerCase()] : undefined;
    if (!m || !key) continue;
    const value = clean(m[2]);
    if (key === "name") {
      cur = { name: value, category: "Other", email: "", phone: "", address: "", source: "" };
      if (value) out.push(cur);
      continue;
    }
    if (!cur) continue;
    if (key === "category") cur.category = matchCategory(value);
    else if (key === "email") cur.email = (EMAIL.exec(value)?.[0] ?? "").toLowerCase();
    else if (key === "source") cur.source = (URL_RE.exec(value)?.[0] ?? "").replace(/[.,;:!?]+$/, "");
    else cur[key] = value;
  }
  return out;
}

/** Text with contact details in it (an email, a link or a phone number), as opposed to "I found nothing". */
export function looksLikeListing(text: string): boolean {
  return EMAIL.test(text) || URL_RE.test(text) || /\d{3}[\s-]?\d{3,4}/.test(text);
}

/** One key per page: no www./m., no trailing slash, no tracking parameters. null for anything that isn't a web address. */
export function pageKey(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|web|mbasic)\./, "");
  const path = u.pathname.replace(/\/+$/, "").toLowerCase();
  const query = [...u.searchParams]
    .filter(([k]) => !/^(utm_|fbclid$|gclid$|mibextid$|ref$|__)/i.test(k))
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("&");
  return `${host}${path}${query ? `?${query}` : ""}`;
}

const URLS = /https?:\/\/[^\s<>()[\]"'`]+/gi;

/** What Claude's web tools actually returned in this search. */
export class Seen {
  private pages = new Set<string>();
  private texts: string[] = [];
  private blob: string | null = null;
  /** Error codes from failed searches or fetches (rate limits, outages). */
  readonly errors: string[] = [];

  private page(url: string) {
    const k = pageKey(url);
    if (k) this.pages.add(k);
  }

  private text(t: string) {
    if (!t) return;
    this.texts.push(t);
    this.blob = null;
  }

  add(blocks: readonly Anthropic.Beta.BetaContentBlock[]): void {
    for (const b of blocks) {
      if (b.type === "web_search_tool_result") {
        if (Array.isArray(b.content)) for (const r of b.content) this.page(r.url);
        else this.errors.push(b.content.error_code);
      } else if (b.type === "web_fetch_tool_result") {
        if (b.content.type === "web_fetch_result") {
          this.page(b.content.url);
          const src = b.content.content.source;
          if (src.type === "text") this.text(src.data);
        } else this.errors.push(b.content.error_code);
      } else if (b.type === "code_execution_tool_result" || b.type === "bash_code_execution_tool_result") {
        // Dynamic filtering: code that sifts search results. Its output is readable unless encrypted.
        const c = b.content;
        if ((c.type === "code_execution_result" || c.type === "bash_code_execution_result") && c.stdout) {
          this.text(c.stdout);
          for (const u of c.stdout.match(URLS) ?? []) this.page(u);
        }
      } else if (b.type === "text") {
        for (const c of b.citations ?? []) {
          if ("url" in c && typeof c.url === "string") this.page(c.url);
          if (c.cited_text) this.text(c.cited_text);
        }
      }
    }
  }

  get pageCount(): number {
    return this.pages.size;
  }

  /** The page was among the search results or fetched pages. */
  sawPage(url: string): boolean {
    const k = pageKey(url);
    return !!k && this.pages.has(k);
  }

  /** The address appears in page text we can read. */
  sawEmail(email: string): boolean {
    if (!email) return false;
    this.blob ??= this.texts.join("\n").toLowerCase();
    return this.blob.includes(email.toLowerCase());
  }
}

/** Claude's answer: the text after its last search, fetch or filter step. */
export function finalText(blocks: readonly Anthropic.Beta.BetaContentBlock[]): string {
  let start = 0;
  blocks.forEach((b, i) => {
    if (b.type !== "text" && b.type !== "thinking" && b.type !== "redacted_thinking") start = i + 1;
  });
  return blocks
    .slice(start)
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("");
}
