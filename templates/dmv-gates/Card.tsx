"use client";

import { ArrowRight, Phone, UserPlus } from "lucide-react";
import type { ReactNode } from "react";
import { visibleSections } from "@/lib/design/sections";
import type { ReorderableSection } from "@/lib/types";
import { phoneDigits } from "@/lib/validate";
import { cn } from "@/lib/utils";
import { MessageIcon, ShareButton, useContactActions } from "@/components/card/actions";
import { useCard } from "@/components/card/context";
import { ServiceChips, usePrimaryCta, useServices } from "@/components/card/extras";
import { useLabels } from "@/components/card/labels";
import { CardImage, Logo, NameText } from "@/components/card/primitives";
import { AboutBlock, CardFooter, ContactList, MapBlock, QuoteBlock, SocialLinks } from "@/components/card/sections";
import { InquiryFormBlock } from "@/components/card/inquiry-form";
import type { TemplateProps } from "../types";

const FEATURED = [
  { src: "/mock/dmv-gates/barcelona.png", name: "Barcelona", detail: "Single sliding driveway gate", alt: "Single sliding driveway steel gate, Barcelona style", href: "https://dmvgates.com/product/single-sliding-driveway-steel-gate-barcelona/" },
  { src: "/mock/dmv-gates/valencia.png", name: "Valencia", detail: "Dual swing driveway gate", alt: "Dual swing driveway gate, Valencia style", href: "https://dmvgates.com/product/dual-swing-driveway-gate-valencia/" },
  { src: "/mock/dmv-gates/avila.png", name: "Ávila", detail: "Dual swing driveway gate", alt: "Dual swing driveway gate, Ávila style", href: "https://dmvgates.com/product/dual-swing-driveway-gate-avila/" },
];

/**
 * DMV Gates. Matches the showroom site: a rust bar with the phone, the logo,
 * a full-width gate photo, then Free estimate. Services are chips. The rest
 * of the card is the shared sections in the order the editor sets.
 */

export default function DmvGatesCard({ bundle, tokens, mode }: TemplateProps) {
  const { card } = bundle;
  const { isHidden } = useCard();
  const services = useServices();
  const H1 = mode === "public" ? "h1" : "p";
  const cover = !isHidden("backgroundPhoto") && card.backgroundPhotoUrl ? card.backgroundPhotoUrl : null;
  const blocks = visibleSections(bundle);

  const render = (id: ReorderableSection): ReactNode => {
    switch (id) {
      case "about":
        return <AboutBlock tone="background" />;
      case "quote":
        return <QuoteBlock tone="background" className="border-l-4 border-c-accent py-1 pl-4" />;
      case "photos":
        return null;
      case "map":
        return <MapBlock tone="background" />;
      case "contact":
        return <ContactList tone="background" />;
      case "socials":
        return <SocialLinks tone="background" variant="rows" />;
      case "inquiry":
        return <InquiryFormBlock tone="background" />;
      default:
        return null;
    }
  };

  return (
    <div data-template="dmv-gates" className="min-h-[var(--c-vh)] bg-c-bg text-c-on-bg">
      <div className="flex items-center justify-between gap-3 bg-c-primary px-4 py-2.5 text-c-on-primary">
        {card.phone ? (
          <a href={`tel:${phoneDigits(card.phone)}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold tracking-wide">
            <Phone aria-hidden className="size-4" strokeWidth={2.25} />
            {card.phone}
          </a>
        ) : (
          <span className="text-sm font-semibold tracking-wide">{card.company || card.name}</span>
        )}
        <ShareButton className="text-c-on-primary hover:bg-white/15" />
      </div>

      <header className="mx-auto flex max-w-[480px] flex-col gap-4 px-5 pt-5 @4xl:max-w-[1080px] @4xl:px-10">
        <Logo on={tokens.background} className="h-14 w-auto max-w-[240px] object-contain object-left" />
        <div className="flex flex-col gap-1">
          <H1 className="card-display text-[clamp(2rem,8cqi,2.75rem)] leading-[0.95] tracking-[-0.03em]">
            <NameText name={card.name} />
          </H1>
          {card.title && <p className="text-sm font-semibold tracking-[0.14em] text-c-accent uppercase">{card.title}</p>}
        </div>
      </header>

      {cover && (
        <div className="mx-auto mt-5 max-w-[480px] px-5 @4xl:max-w-[1080px] @4xl:px-10">
          <div className="aspect-[4/3] overflow-hidden bg-c-surface">
            <CardImage
              src={cover}
              alt={card.backgroundPhotoAlt || ""}
              sizes="(min-width: 1024px) 1000px, 90vw"
              priority
              focal={card.backgroundFocalPoint}
              className="size-full"
              failTone="surface"
            />
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[480px] flex-col gap-8 px-5 pt-6 pb-16 @4xl:max-w-[1080px] @4xl:px-10">
        <Actions />
        {services.length > 0 && <ServiceChips tone="background" />}
        {!card.hiddenSections.includes("photos") && <FeaturedProducts />}
        <BookAppointment />
        {blocks.map((id) => {
          const node = render(id);
          return node ? <div key={id}>{node}</div> : null;
        })}
        <CardFooter tone="background" />
      </div>
    </div>
  );
}

function FeaturedProducts() {
  const { bundle } = useCard();
  const own = [...bundle.photos].sort((a, b) => a.position - b.position);
  const items = own.length
    ? own.map((p) => ({ src: p.thumbUrl || p.url, name: p.caption?.trim() || "Project", detail: p.tag?.trim() || "", alt: p.alt || p.caption || "", href: "" }))
    : FEATURED;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="card-display text-center text-[1.65rem] leading-none tracking-[-0.03em]">Featured products</h2>
      <ul className="grid grid-cols-3 gap-2">
        {items.map((item) => {
          const body = (
            <>
              <span className="block aspect-square overflow-hidden bg-c-surface">
                <CardImage src={item.src} alt={item.alt} sizes="160px" className="size-full" failTone="surface" />
              </span>
              <span className="mt-2 block text-[13px] leading-tight font-semibold">{item.name}</span>
              {item.detail && <span className="mt-0.5 block text-[11px] leading-tight text-c-on-bg/70">{item.detail}</span>}
            </>
          );
          return (
            <li key={item.src}>
              {item.href ? (
                <a href={item.href} target="_blank" rel="noreferrer" className="block">
                  {body}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function BookAppointment() {
  return (
    <section className="flex flex-col items-start gap-3 border border-c-bg-line bg-c-surface px-5 py-6">
      <p className="text-[11px] font-semibold tracking-[0.16em] text-c-accent uppercase">Book your free appointment now</p>
      <h2 className="card-display text-[1.85rem] leading-none tracking-[-0.03em]">Book your appointment</h2>
      <p className="text-sm leading-relaxed text-c-on-bg/80">Not sure where to start? Let us measure your gate, assess your security and privacy needs, or provide on-site service.</p>
    </section>
  );
}

function Actions() {
  const cta = usePrimaryCta("Free estimate");
  const { call, message, messageLabel, saveContact } = useContactActions();
  const L = useLabels();
  const ext = (href: string) => (href.startsWith("http") ? { target: "_blank" as const, rel: "noreferrer" } : {});

  return (
    <div className="flex flex-col gap-2">
      {cta && (
        <a
          href={cta.href}
          {...(cta.external ? ext(cta.href) : {})}
          className="cbtn cbtn-primary group min-h-14 w-full justify-between px-5 text-left"
        >
          <span className="flex min-w-0 flex-col">
            <span className="card-display text-lg leading-tight tracking-wide uppercase">{cta.label}</span>
            {cta.sub && <span className="text-sm font-medium opacity-90">{cta.sub}</span>}
          </span>
          <ArrowRight aria-hidden className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          {cta.external && <span className="sr-only"> (opens in a new tab)</span>}
        </a>
      )}
      <div className="grid grid-cols-2 gap-2">
        {call && cta?.kind !== "call" && (
          <a href={call} className="inline-flex min-h-12 items-center justify-center gap-2 border border-c-bg-line px-3 text-sm font-semibold">
            <Phone aria-hidden className="size-4" />
            {L.call}
          </a>
        )}
        {message && cta?.kind !== "message" && (
          <a href={message} {...ext(message)} className="inline-flex min-h-12 items-center justify-center gap-2 border border-c-bg-line px-3 text-sm font-semibold">
            <MessageIcon className="size-4" />
            {messageLabel}
          </a>
        )}
        <button type="button" onClick={saveContact} className={cn("inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 border border-c-bg-line px-3 text-sm font-semibold", !call && !message && "col-span-2")}>
          <UserPlus aria-hidden className="size-4" />
          {L.save}
        </button>
      </div>
    </div>
  );
}
