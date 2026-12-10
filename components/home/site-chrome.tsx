"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { TapikLogo } from "@/components/brand/tapik-logo";
import { MessageDialog } from "@/components/home/message-dialog";
import { AUDIENCE_LINKS } from "@/lib/audience-links";
import { BRAND } from "@/lib/brand";

/** One openly licensed photo on the page, for the footer's credits list. */
export type SiteCredit = { url: string; credit: string; page: string };

/** Opens "Message us", optionally with "What do you need?" filled in. */
const AskContext = createContext<(note?: string) => void>(() => {});

/**
 * The public site's frame: the dark page, the footer, and the one "Message us" dialog every
 * button on the page opens. Pages put their own header (SiteNav) and content inside.
 */
export function SiteShell({ children, credits = [] }: { children: ReactNode; credits?: SiteCredit[] }) {
  const [ask, setAsk] = useState<{ open: boolean; note: string }>({ open: false, note: "" });
  const open = (note = "") => setAsk({ open: true, note });

  return (
    <AskContext.Provider value={open}>
      <div className="chrono">
        {children}
        <SiteFooter credits={credits} />
        <MessageDialog open={ask.open} note={ask.note} onClose={() => setAsk((a) => ({ ...a, open: false }))} />
      </div>
    </AskContext.Provider>
  );
}

/** A button that opens "Message us". Closes the phone menu first when it sits inside it. */
export function AskButton({ note, className = "primary", children = "Message us" }: { note?: string; className?: string; children?: ReactNode }) {
  const ask = useContext(AskContext);
  return (
    <button
      type="button"
      className={className}
      onClick={(event) => {
        event.currentTarget.closest("details")?.removeAttribute("open");
        ask(note);
      }}
    >
      {children}
    </button>
  );
}

type SitePage = "templates" | "pricing" | "how";

/** The site header. `current` marks the page the visitor is on. */
export function SiteNav({ current }: { current?: SitePage }) {
  const here = (page: SitePage) => (current === page ? "page" : undefined);
  return (
    <header className="nav">
      <TapikLogo href="/" size="md" />
      <nav className="nav-links" aria-label="Site">
        <Link href="/templates" aria-current={here("templates")}>
          Templates
        </Link>
        <Link href="/pricing" aria-current={here("pricing")}>
          Pricing
        </Link>
        <Link href="/#samples">Sample cards</Link>
        <Link href="/how-it-works" aria-current={here("how")}>
          How it works
        </Link>
      </nav>
      <div className="nav-actions">
        <AskButton />
      </div>
      <details className="nav-menu">
        <summary>Menu</summary>
        <div>
          <Link href="/templates" aria-current={here("templates")}>
            Templates
          </Link>
          <Link href="/pricing" aria-current={here("pricing")}>
            Pricing
          </Link>
          <Link href="/#samples">Sample cards</Link>
          <Link href="/how-it-works" aria-current={here("how")}>
            How it works
          </Link>
          <AskButton />
        </div>
      </details>
    </header>
  );
}

function SiteFooter({ credits }: { credits: SiteCredit[] }) {
  return (
    <>
      <p className="giant" aria-hidden data-word={BRAND.name} />
      <footer className="foot">
        <TapikLogo href="/" size="sm" />
        <nav aria-label="Footer">
          <AskButton className="text-link" />
          <Link href="/templates">Templates</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/design">Style guide</Link>
        </nav>
        <nav aria-label="Cards for" className="foot-for">
          <span>Cards for</span>
          {AUDIENCE_LINKS.map((a) => (
            <Link key={a.slug} href={`/for/${a.slug}`}>
              {a.label}
            </Link>
          ))}
        </nav>
        {credits.length > 0 ? (
          <details className="credits">
            <summary>Photograph credits</summary>
            <ul>
              {credits.map((c) => (
                <li key={c.url}>
                  <a href={c.page}>{c.credit}</a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </footer>
    </>
  );
}
