"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Link2, QrCode, Smartphone } from "lucide-react";
import { LiveShowcase } from "@/components/home/live-showcase";
import { AskButton, SiteNav, SiteShell, type SiteCredit } from "@/components/home/site-chrome";
import { BRAND } from "@/lib/brand";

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

  return (
    <SiteShell credits={credits}>
      <div className="stage">
        <SiteNav />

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
            <AskButton />
            <Link href="/templates" className="text-link">
              See all the templates
            </Link>
          </div>
        </div>
      </div>

      <section className="samples" id="samples" aria-labelledby="samples-h">
        <h2 id="samples-h">{pagesHeading(cards.length)}</h2>
        {cards.length === 0 ? (
          <p className="empty">
            Nothing is published yet. <AskButton className="text-link" />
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
    </SiteShell>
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

function uniqueCredits(cards: ReelCard[]): SiteCredit[] {
  const seen = new Set<string>();
  const list: SiteCredit[] = [];
  for (const card of cards) {
    for (const frame of card.frames) {
      if (!frame.credit || seen.has(frame.src)) continue;
      seen.add(frame.src);
      list.push({ url: frame.src, credit: frame.credit, page: frame.page });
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
