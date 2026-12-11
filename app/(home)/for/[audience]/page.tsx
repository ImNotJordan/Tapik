import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SkeletonFrame, SkeletonTiles, tileShape } from "@/components/home/gallery-skeleton";
import { AskButton, SiteNav, SiteShell } from "@/components/home/site-chrome";
import { TemplateTile } from "@/components/home/template-tile";
import { JsonLd, breadcrumbs } from "@/components/seo/json-ld";
import { AUDIENCE_PAGES, audiencePage, audienceTemplates, type AudiencePage } from "@/lib/audiences";
import { BRAND, SITE_URL } from "@/lib/brand";
import { EVERY_CARD } from "@/lib/gallery";
import { getShownTemplates } from "@/lib/services/public-gallery";

// Same as /templates/[id]: params is read at the top so an unknown audience gets the not-found page
// (status 200 with noindex on the first visit to that address, a stored 404 after) and
// generateMetadata reads the same slug. Every audience is prerendered (generateStaticParams); only the
// suggested designs wait for the request, to leave out any the admin hid (Picks).
export const instant = false;

export function generateStaticParams() {
  return AUDIENCE_PAGES.map((a) => ({ audience: a.slug }));
}

export async function generateMetadata({ params }: PageProps<"/for/[audience]">): Promise<Metadata> {
  const { audience } = await params;
  const a = audiencePage(audience);
  if (!a) return {};
  const url = `/for/${a.slug}`;
  return {
    title: a.title,
    description: a.description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: BRAND.name, title: `${a.title} · ${BRAND.name}`, description: a.description },
    twitter: { card: "summary_large_image" },
  };
}

export default async function AudiencePage({ params }: PageProps<"/for/[audience]">) {
  const { audience } = await params;
  const a = audiencePage(audience);
  if (!a) notFound();

  return (
    <SiteShell>
      <JsonLd data={breadcrumbs(SITE_URL, [[BRAND.name, "/"], [a.label]])} />
      <SiteNav />
      <main className="gallery aud">
        <header className="gallery-head">
          <h1>{a.h1}</h1>
          <p className="lede">{a.lede}</p>
          <div className="cta">
            <AskButton note={a.askNote}>Get your card</AskButton>
            <a href="#designs" className="text-link">
              See the designs
            </a>
          </div>
        </header>

        <section id="designs" className="gallery-group" aria-labelledby="designs-h">
          <h2 id="designs-h">{a.picksHeading}</h2>
          <Suspense fallback={<PicksSkeleton a={a} />}>
            <Picks a={a} />
          </Suspense>
          <p className="tpl-note">Open a design to try it live and switch its colors. The people and businesses on the samples are made up.</p>
        </section>

        <section className="aud-jobs" aria-labelledby="jobs-h">
          <h2 id="jobs-h">{a.jobsHeading}</h2>
          <dl>
            {a.jobs.map((job) => (
              <div key={job.title}>
                <dt>{job.title}</dt>
                <dd>{job.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="aud-every" aria-labelledby="every-h">
          <h2 id="every-h">On every card, whichever design</h2>
          <ul>
            {EVERY_CARD.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>

        <section className="gallery-ask" aria-labelledby="ask-h">
          <h2 id="ask-h">{a.askHeading}</h2>
          <p>{a.askText}</p>
          <AskButton note={a.askNote} />
        </section>

        <p className="tpl-all">
          <Link href="/templates" className="text-link">
            See all templates
          </Link>
        </p>
      </main>
    </SiteShell>
  );
}

/** The audience's suggested designs that are on show (not hidden by the admin), each with why it fits. */
async function Picks({ a }: { a: AudiencePage }) {
  const picks = audienceTemplates(a, await getShownTemplates());
  return (
    <ul className="gallery-grid">
      {picks.map(({ t, why }, i) => (
        <li key={t.id}>
          <TemplateTile t={t} blurb={why} eager={i < 4} />
        </li>
      ))}
    </ul>
  );
}

/** The suggestions while they load, in the shape they have when nothing is hidden. */
function PicksSkeleton({ a }: { a: AudiencePage }) {
  return (
    <SkeletonFrame label="Loading designs…">
      <SkeletonTiles tiles={audienceTemplates(a).map((p) => tileShape(p.t, p.why))} />
    </SkeletonFrame>
  );
}
