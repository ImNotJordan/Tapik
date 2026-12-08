"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Link2, QrCode, Smartphone } from "lucide-react";
import { TapikLogo } from "@/components/brand/tapik-logo";
import { LiveShowcase } from "@/components/home/live-showcase";
import { BRAND } from "@/lib/brand";
import { INQUIRY_LOCAL_KEY, type Inquiry } from "@/lib/inquiries";

export type Frame = { src: string; alt: string; credit: string; page: string };

export type ReelCard = {
  slug: string;
  name: string;
  title: string;
  company: string;
  quote: string;
  logo: string;
  frames: Frame[];
};

const OPENS = [
  { icon: Smartphone, label: "NFC tap", detail: "The card they hold" },
  { icon: QrCode, label: "QR code", detail: "A scan from the print" },
  { icon: Link2, label: "Link", detail: "An address they can send" },
] as const;

const COUNT = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

export function Landing({ cards }: { cards: ReelCard[] }) {
  const [headline, rest] = splitTagline(BRAND.tagline);
  const credits = uniqueCredits(cards);
  const [asking, setAsking] = useState(false);

  function ask(event: { currentTarget: HTMLElement }) {
    event.currentTarget.closest("details")?.removeAttribute("open");
    setAsking(true);
  }

  return (
    <div className="chrono">
      <div className="stage">
        <header className="nav">
          <TapikLogo href="/" size="md" />
          <nav className="nav-links" aria-label="Page">
            <a href="#samples">Sample cards</a>
            <a href="#opens">How it opens</a>
          </nav>
          <div className="nav-actions">
            <button type="button" className="primary" onClick={ask}>
              Message us
            </button>
          </div>
          <details className="nav-menu">
            <summary>Menu</summary>
            <div>
              <a href="#samples">Sample cards</a>
              <a href="#opens">How it opens</a>
              <Link href="/design">Style guide</Link>
              <button type="button" className="primary" onClick={ask}>
                Message us
              </button>
            </div>
          </details>
        </header>

        <div className="hero">
          <div className="collage">
            <LiveShowcase />
            <ul className="badges">
              {OPENS.map((item) => (
                <li key={item.label}>
                  <span className="mark">
                    <item.icon aria-hidden size={20} strokeWidth={1.75} />
                  </span>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <h1>
            {headline}
            {rest ? <span>{rest}</span> : null}
          </h1>
          <p className="lede">
            {BRAND.name} makes NFC and QR business cards for businesses across the Philippines. One tap opens your page: call, message, save
            the contact, see your photos, find your office. Made in {BRAND.city}.
          </p>
          <p className="lede lede-try">Try it: scroll and tap inside the phone.</p>
          <div className="cta">
            <button type="button" className="primary" onClick={ask}>
              Message us
            </button>
          </div>
        </div>
      </div>

      <section className="samples" id="samples" aria-labelledby="samples-h">
        <h2 id="samples-h">{pagesHeading(cards.length)}</h2>
        {cards.length === 0 ? (
          <p className="empty">
            Nothing is published yet.{" "}
            <button type="button" className="text-link" onClick={ask}>
              Message us
            </button>
          </p>
        ) : (
          <ul>
            {cards.map((card) => (
              <li key={card.slug}>
                <Link href={`/c/${card.slug}`} className="sample">
                  {card.frames[0] ? (
                    <span className="sample-photo">
                      <Image src={card.frames[0].src} alt={card.frames[0].alt} fill sizes="(max-width: 980px) 100vw, 340px" />
                    </span>
                  ) : (
                    <span className="mono" aria-hidden>
                      {initials(card.name)}
                    </span>
                  )}
                  <img className="biz-logo" src={card.logo} alt="" />
                  <span className="sample-name">{card.name}</span>
                  <span className="sample-role">{card.title}</span>
                  <span className="sample-co">{card.company}</span>
                  <span className="sample-go">
                    Open this card
                    <ArrowUpRight aria-hidden size={16} strokeWidth={1.75} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="opens" id="opens" aria-labelledby="opens-h">
        <h2 id="opens-h">One page. From a tap, a code, or a link.</h2>
        <dl>
          <div>
            <dt>From a tap</dt>
            <dd>The NFC card opens this page on the phone already in their hand.</dd>
          </div>
          <div>
            <dt>From a code</dt>
            <dd>The same page opens when someone scans the QR code.</dd>
          </div>
          <div>
            <dt>From a link</dt>
            <dd>The page is the address you send, save, or print on the card.</dd>
          </div>
        </dl>
      </section>

      <p className="giant" aria-hidden data-word={BRAND.name} />
      <footer className="foot">
        <TapikLogo href="/" size="sm" />
        <nav aria-label="Footer">
          <button type="button" className="text-link" onClick={ask}>
            Message us
          </button>
          <Link href="/design">Style guide</Link>
        </nav>
        {credits.length > 0 ? (
          <details className="credits">
            <summary>Photograph credits</summary>
            <ul>
              {credits.map((frame) => (
                <li key={frame.src}>
                  <a href={frame.page}>{frame.credit}</a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </footer>
      <MessageDialog open={asking} onClose={() => setAsking(false)} />
    </div>
  );
}

function MessageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  useEffect(() => {
    if (open) return;
    setSent(false);
    setError("");
  }, [open]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    const data = new FormData(event.currentTarget);
    const payload = {
      name: String(data.get("name") ?? ""),
      contact: String(data.get("contact") ?? ""),
      note: String(data.get("note") ?? ""),
      website: String(data.get("website") ?? ""),
    };
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; stored?: string };
      if (!res.ok || !body.ok) {
        setError(body.error || "The message didn't send. Try again.");
        return;
      }
      if (body.stored === "local") {
        const item: Inquiry = {
          id: crypto.randomUUID(),
          name: payload.name.trim(),
          contact: payload.contact.trim(),
          note: payload.note.trim(),
          seen: false,
          createdAt: new Date().toISOString(),
        };
        const prev = JSON.parse(window.localStorage.getItem(INQUIRY_LOCAL_KEY) || "[]") as Inquiry[];
        window.localStorage.setItem(INQUIRY_LOCAL_KEY, JSON.stringify([item, ...(Array.isArray(prev) ? prev : [])]));
      }
      setSent(true);
    } catch {
      setError("The message didn't send. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={ref} className="message" aria-labelledby={titleId} onClose={onClose}>
      {sent ? (
        <div className="message-body">
          <h2 id={titleId}>Message sent</h2>
          <p>We have your name and how to reach you. Someone in the studio will follow up.</p>
          <div className="row">
            <button type="button" className="primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <h2 id={titleId}>Message us</h2>
          <p>Tell us you want a card. The studio keeps your name so we know who to reply to.</p>
          <label>
            Name
            <input name="name" autoComplete="name" required minLength={2} maxLength={80} />
          </label>
          <label>
            Email or mobile
            <input name="contact" autoComplete="email" required maxLength={120} />
          </label>
          <label>
            What do you need?
            <textarea name="note" maxLength={500} rows={3} />
          </label>
          <label className="hp">
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <div className="row">
            <button type="button" className="text-link" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={pending}>
              {pending ? "Sending" : "Send message"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

function splitTagline(tagline: string): [string, string] {
  const comma = tagline.indexOf(",");
  if (comma === -1) return [tagline, ""];
  return [tagline.slice(0, comma + 1), tagline.slice(comma + 1).trim()];
}

function pagesHeading(count: number) {
  if (count === 0) return "Published cards";
  const word = COUNT[count] ?? String(count);
  return `${word} ${count === 1 ? "page" : "pages"}, already published`;
}

function uniqueCredits(cards: ReelCard[]) {
  const seen = new Set<string>();
  const list: Frame[] = [];
  for (const card of cards) {
    for (const frame of card.frames) {
      if (!frame.credit || seen.has(frame.src)) continue;
      seen.add(frame.src);
      list.push(frame);
    }
  }
  return list;
}

function initials(name: string) {
  return name
    .split(" ")
    .filter((part) => part[0] && part[0] === part[0].toUpperCase() && part[0] !== part[0].toLowerCase())
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}
