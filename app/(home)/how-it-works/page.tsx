import type { Metadata } from "next";
import Link from "next/link";
import { AskButton, SiteNav, SiteShell } from "@/components/home/site-chrome";
import { JsonLd, breadcrumbs } from "@/components/seo/json-ld";
import { BRAND, SITE_URL } from "@/lib/brand";
import { FAQ, HOW_DESCRIPTION, HOW_TITLE, ORDER_STEPS, TAP_STEPS, type HowStep } from "@/lib/how-it-works";

export const metadata: Metadata = {
  title: HOW_TITLE,
  description: HOW_DESCRIPTION,
  alternates: { canonical: "/how-it-works" },
  openGraph: { type: "website", url: "/how-it-works", siteName: BRAND.name, title: `${HOW_TITLE} · ${BRAND.name}`, description: HOW_DESCRIPTION },
  twitter: { card: "summary_large_image" },
};

const ASK_NOTE = `I'd like to order a ${BRAND.name} card.`;

export default function HowItWorksPage() {
  return (
    <SiteShell>
      <JsonLd data={breadcrumbs(SITE_URL, [[BRAND.name, "/"], ["How it works"]])} />
      <SiteNav current="how" />
      <main className="gallery aud how">
        <header className="gallery-head">
          <h1>{HOW_TITLE}</h1>
          <p className="lede">A {BRAND.name} card opens your own page on the other person&apos;s phone, from a tap, a QR code or a link. No app needed.</p>
        </header>

        <section className="aud-jobs" aria-labelledby="tap-h">
          <h2 id="tap-h">From a tap to a saved contact</h2>
          <Steps steps={TAP_STEPS} />
        </section>

        <section className="aud-jobs" aria-labelledby="order-h">
          <h2 id="order-h">Getting your card</h2>
          <Steps steps={ORDER_STEPS} />
        </section>

        <section className="aud-every how-faq" aria-labelledby="faq-h">
          <h2 id="faq-h">Questions</h2>
          <dl>
            {FAQ.map((f) => (
              <div key={f.q}>
                <dt>{f.q}</dt>
                <dd>
                  {f.a}
                  {f.link ? (
                    <>
                      {" "}
                      <Link href={f.link.href} className="price-inline">
                        {f.link.label}
                      </Link>
                      .
                    </>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="gallery-ask" aria-labelledby="ask-h">
          <h2 id="ask-h">Ready for your card?</h2>
          <p>Message us with your name and business, and we will send you a price for the card.</p>
          <AskButton note={ASK_NOTE} />
        </section>
      </main>
    </SiteShell>
  );
}

function Steps({ steps }: { steps: HowStep[] }) {
  return (
    <ol className="how-steps">
      {steps.map((s, i) => (
        <li key={s.title}>
          <span className="how-n" aria-hidden>
            {i + 1}
          </span>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
        </li>
      ))}
    </ol>
  );
}
