import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SkeletonFrame, SkeletonTiles, tileShape } from "@/components/home/gallery-skeleton";
import { AskButton, SiteNav, SiteShell } from "@/components/home/site-chrome";
import { TemplateLive, type ThemeChoice } from "@/components/home/template-live";
import { TemplateTile } from "@/components/home/template-tile";
import { JsonLd, breadcrumbs } from "@/components/seo/json-ld";
import { BRAND, SITE_URL } from "@/lib/brand";
import {
  EVERY_CARD,
  GALLERY_TEMPLATES,
  categorySlug,
  galleryTemplate,
  relatedTemplates,
  sampleCard,
  sampleCredits,
  templateFeatures,
} from "@/lib/gallery";
import { getShownTemplates } from "@/lib/services/public-gallery";
import { getTheme } from "@/templates/registry";
import type { TemplateManifest } from "@/templates/types";

// params is read at the top, not inside <Suspense>: an id outside the gallery (a client-made or
// held-back template) gets the not-found page, and generateMetadata reads the same id. Every gallery
// id is prerendered (generateStaticParams), so a visit only waits on that prerendered page.
// Whether the admin hid the design is read at request time, inside <Suspense> (MoreLikeThis), so the
// page stays prerendered; a hidden design's page then turns into "not available" (see not-found.tsx).
// Because of that streamed part, the first visit to an address Next.js hasn't seen gets the App Shell
// first (status 200 with noindex), and later visits a stored 404 (Partial Prefetching; see
// node_modules/next/dist/docs/01-app/02-guides/incremental-static-regeneration-cache-components.md).
export const instant = false;

export function generateStaticParams() {
  return GALLERY_TEMPLATES.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/templates/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = galleryTemplate(id);
  if (!t) return {};
  const title = `${t.name}: ${t.category.toLowerCase()} business card template`;
  const description = `${t.description} Best for: ${t.bestFor}`;
  return {
    title,
    description,
    alternates: { canonical: `/templates/${t.id}` },
    openGraph: { type: "website", url: `/templates/${t.id}`, siteName: BRAND.name, title: `${title} · ${BRAND.name}`, description },
    twitter: { card: "summary_large_image" },
  };
}

export default async function TemplatePage({ params }: PageProps<"/templates/[id]">) {
  const { id } = await params;
  const t = galleryTemplate(id);
  if (!t) notFound();

  const bundle = sampleCard(t);
  const themes: ThemeChoice[] = t.themes.map((th) => ({ id: th.id, name: th.name, background: th.tokens.background, primary: th.tokens.primary }));
  const features = templateFeatures(t);
  const credits = sampleCredits(bundle);

  return (
    <SiteShell credits={credits}>
      <JsonLd
        data={breadcrumbs(SITE_URL, [
          [BRAND.name, "/"],
          ["Templates", "/templates"],
          [t.name],
        ])}
      />
      <SiteNav current="templates" />
      <main className="tpl-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <ol>
            <li>
              <Link href="/templates">Templates</Link>
            </li>
            <li>
              <Link href={`/templates#${categorySlug(t.category)}`}>{t.category}</Link>
            </li>
            <li aria-current="page">{t.name}</li>
          </ol>
        </nav>

        <div className="tpl-layout">
          <header className="tpl-head">
            <h1>{t.name}</h1>
            <p className="lede">{t.description}</p>
            <p className="tpl-best">
              <strong>Best for</strong> {t.bestFor}
            </p>
            <div className="tpl-cta">
              <AskButton note={`I'd like a card with the ${t.name} template.`}>Get this card</AskButton>
            </div>
          </header>

          <div className="tpl-stage">
            <TemplateLive bundle={bundle} themes={themes} initialTheme={getTheme(t.id, bundle.card.themeId).id} />
          </div>

          <div className="tpl-body">
            <section aria-labelledby="looks-h">
              <h2 id="looks-h">What it looks like</h2>
              <ul>
                {t.traits.map((trait) => (
                  <li key={trait}>{trait}</li>
                ))}
              </ul>
            </section>
            {features.length > 0 ? (
              <section aria-labelledby="extras-h">
                <h2 id="extras-h">This design can also show</h2>
                <ul>
                  {features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            <section aria-labelledby="every-h">
              <h2 id="every-h">On every card</h2>
              <ul>
                {EVERY_CARD.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </section>
            <p className="tpl-note">
              The person, business and numbers on this sample are made up. Your card shows your own.
              {credits.length > 0 ? " Photo credits are at the bottom of the page." : null}
            </p>
          </div>
        </div>

        <Suspense fallback={<MoreLikeThisSkeleton t={t} />}>
          <MoreLikeThis t={t} />
        </Suspense>
        <p className="tpl-all">
          <Link href="/templates" className="text-link">
            See all templates
          </Link>
        </p>
      </main>
    </SiteShell>
  );
}

const moreHeading = (t: TemplateManifest) => `More ${t.category.toLowerCase()} templates`;

/**
 * Read at request time with the designs on show (lib/services/public-gallery.ts). A design the admin hid
 * from clients gets the not-found page instead; the page has started streaming by then, so the status
 * stays 200 and Next.js adds a noindex tag (node_modules/next/dist/docs/01-app/03-api-reference/04-functions/not-found.md).
 * Nothing links to a hidden design's page any more, so this is for old links and bookmarks.
 * The rest get up to four other designs on show in the same category.
 */
async function MoreLikeThis({ t }: { t: TemplateManifest }) {
  const shown = await getShownTemplates();
  if (!shown.some((s) => s.id === t.id)) notFound();
  const related = relatedTemplates(t, 4, shown);
  if (related.length === 0) return null;
  return (
    <section className="gallery-group" aria-labelledby="more-h">
      <h2 id="more-h">{moreHeading(t)}</h2>
      <ul className="gallery-grid">
        {related.map((r) => (
          <li key={r.id}>
            <TemplateTile t={r} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "More like this" while it loads, in the shape it has when nothing is hidden. */
function MoreLikeThisSkeleton({ t }: { t: TemplateManifest }) {
  const related = relatedTemplates(t);
  if (related.length === 0) return null;
  return (
    <div className="gallery-group">
      <h2>{moreHeading(t)}</h2>
      <SkeletonFrame label="Loading more templates…">
        <SkeletonTiles tiles={related.map((r) => tileShape(r))} />
      </SkeletonFrame>
    </div>
  );
}
