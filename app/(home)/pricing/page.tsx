import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PriceSkeleton } from "@/components/home/price-skeleton";
import { AskButton, SiteNav, SiteShell } from "@/components/home/site-chrome";
import { TemplateTile } from "@/components/home/template-tile";
import { JsonLd, breadcrumbs } from "@/components/seo/json-ld";
import { BRAND, SITE_URL } from "@/lib/brand";
import { priceList } from "@/lib/price-list";
import { formatPeso } from "@/lib/pricing";
import { isFirebaseMode } from "@/lib/services/mode";
import { getPublicPricing } from "@/lib/services/public-pricing";

// Prices come from the admin (Settings → Templates & pricing), so the description names none.
const TITLE = "Pricing: NFC business card designs";
const DESCRIPTION =
  "What Tapik digital business card designs cost. Every card comes with a design included; other designs are a one-time price per card, and color themes are free.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  openGraph: { type: "website", url: "/pricing", siteName: BRAND.name, title: `${TITLE} · ${BRAND.name}`, description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
};

const ASK_NOTE = "I'd like a price for a Tapik card.";

export default function PricingPage() {
  return (
    <SiteShell>
      <JsonLd data={breadcrumbs(SITE_URL, [[BRAND.name, "/"], ["Pricing"]])} />
      <SiteNav current="pricing" />
      <main className="gallery aud price">
        <header className="gallery-head">
          <h1>Pricing</h1>
          <p className="lede">
            Every card comes with a design included. Other designs cost a one-time price per card, and color themes are always free.
          </p>
        </header>

        <Suspense fallback={<PriceSkeleton />}>
          <PriceSections />
        </Suspense>

        <section className="aud-every" aria-labelledby="know-h">
          <h2 id="know-h">Good to know</h2>
          <ul>
            <li>A design is paid once for each card.</li>
            <li>Color themes are free on every design.</li>
            <li>Once a design is unlocked for your card, you can switch back to it at no charge.</li>
            <li>A design unlocks once we confirm your payment.</li>
            <li>
              You can try every design live first, on its{" "}
              <Link href="/templates" className="price-inline">
                template page
              </Link>
              .
            </li>
          </ul>
        </section>

        <section className="gallery-ask" aria-labelledby="card-h">
          <h2 id="card-h">The card itself</h2>
          <p>These are the prices for designs. For the card itself and delivery, message us and we will send you a price.</p>
          <AskButton note={ASK_NOTE} />
        </section>
      </main>
    </SiteShell>
  );
}

/** The admin's prices. Read at request time in Firebase mode (never during the build), cached for 15 minutes. */
async function PriceSections() {
  if (isFirebaseMode) await connection();
  const settings = await getPublicPricing();
  const list = priceList(settings);
  return (
    <>
      {list.included.length > 0 ? (
        <section className="gallery-group" aria-labelledby="included-h">
          <h2 id="included-h">Included with your card</h2>
          <ul className="gallery-grid">
            {list.included.map((t, i) => (
              <li key={t.id}>
                <TemplateTile t={t} eager={i < 4} blurb={t.id === settings.defaultTemplateId ? "Included with every card." : "Included at no extra cost."} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {list.paid.map((group) => (
        <section key={group.price} className="gallery-group price-group" aria-labelledby={`price-${group.price}-h`}>
          <h2 id={`price-${group.price}-h`}>
            {formatPeso(group.price)} <span>one time, per card</span>
          </h2>
          <ul className="price-rows">
            {group.templates.map((t) => (
              <li key={t.id}>
                <Link href={`/templates/${t.id}`}>{t.name}</Link>
                <span>{t.bestFor}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
