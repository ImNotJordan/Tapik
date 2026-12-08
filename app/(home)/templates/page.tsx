import type { Metadata } from "next";
import { AskButton, SiteNav, SiteShell } from "@/components/home/site-chrome";
import { TemplateTile } from "@/components/home/template-tile";
import { JsonLd, breadcrumbs } from "@/components/seo/json-ld";
import { BRAND, SITE_URL } from "@/lib/brand";
import { GALLERY_TEMPLATES, galleryByCategory } from "@/lib/gallery";

const TITLE = "Digital business card templates";
const DESCRIPTION = `${GALLERY_TEMPLATES.length} NFC and QR business card designs for real estate, clinics, cafés, churches, companies and creatives in the Philippines. Open any one to try it live.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/templates" },
  openGraph: { type: "website", url: "/templates", siteName: BRAND.name, title: `${TITLE} · ${BRAND.name}`, description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
};

export default function TemplatesPage() {
  const groups = galleryByCategory();
  return (
    <SiteShell>
      <JsonLd data={breadcrumbs(SITE_URL, [[BRAND.name, "/"], ["Templates"]])} />
      <SiteNav current="templates" />
      <main className="gallery">
        <header className="gallery-head">
          <h1>Templates for your card</h1>
          <p className="lede">
            {GALLERY_TEMPLATES.length} designs. Each opens on the phone with your name, photos and buttons to call, message and save your
            contact. Open one to try it live and switch its colors. Pick the one you like and we set up your card in it.
          </p>
          <nav className="gallery-jump" aria-label="Categories">
            {groups.map((g) => (
              <a key={g.slug} href={`#${g.slug}`}>
                {g.category} <span>{g.templates.length}</span>
              </a>
            ))}
          </nav>
        </header>

        {groups.map((g, gi) => (
          <section key={g.slug} id={g.slug} className="gallery-group" aria-labelledby={`${g.slug}-h`}>
            <h2 id={`${g.slug}-h`}>{g.category}</h2>
            <ul className="gallery-grid">
              {g.templates.map((t, i) => (
                <li key={t.id}>
                  <TemplateTile t={t} eager={gi === 0 && i < 4} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="gallery-ask" aria-labelledby="ask-h">
          <h2 id="ask-h">Not sure which one?</h2>
          <p>Tell us what you do and we will suggest one.</p>
          <AskButton note="I'd like help choosing a template." />
        </section>
      </main>
    </SiteShell>
  );
}
