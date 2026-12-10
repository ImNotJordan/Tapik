import type { MetadataRoute } from "next";
import { AUDIENCE_LINKS } from "@/lib/audience-links";
import { SITE_URL } from "@/lib/brand";
import { GALLERY_TEMPLATES } from "@/lib/gallery";

/**
 * /sitemap.xml: Tapik's own pages. Client cards (/c/…) stay crawlable through
 * links but aren't listed here; listing them would push clients' names into
 * search results, which is the client's call, not ours. The template gallery
 * lists every template it shows (lib/gallery.ts); the audience pages come from lib/audience-links.ts.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/templates`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/how-it-works`, changeFrequency: "monthly", priority: 0.7 },
    ...AUDIENCE_LINKS.map((a) => ({ url: `${SITE_URL}/for/${a.slug}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...GALLERY_TEMPLATES.map((t) => ({ url: `${SITE_URL}/templates/${t.id}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
