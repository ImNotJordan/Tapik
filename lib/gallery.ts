/**
 * The public template gallery (/templates): which templates it shows and how it describes them.
 * Built from the manifests, so a new template appears here once it has a poster
 * (scripts/template-posters.ts). The public pages leave out the ones the admin hid from clients
 * (shownTemplates; the settings are read by lib/services/public-gallery.ts).
 * Every sample card here is public and indexed: its people, businesses and links must be made up.
 */
import { creditFor, type PhotoCredit } from "@/lib/mock/credits";
import type { CardBundle, TemplateCategory } from "@/lib/types";
import { getPreview } from "@/templates/previews";
import { CATEGORIES, TEMPLATES } from "@/templates/registry";
import type { TemplateManifest } from "@/templates/types";

/** Every template except the ones made for a single client (their sample is a real business). */
export const GALLERY_TEMPLATES: TemplateManifest[] = TEMPLATES.filter((t) => !t.clientMade);

export function galleryTemplate(id: string): TemplateManifest | undefined {
  return GALLERY_TEMPLATES.find((t) => t.id === id);
}

/** What the public pages need from the admin's settings to know which designs to show. */
export type GalleryVisibility = { defaultTemplateId: string; disabledTemplates: readonly string[] };

/**
 * The gallery templates the public pages show (/templates, each template's page, /for/…, /pricing and
 * the sitemap): all of them except the ones the admin hid from clients (Studio → Templates). The
 * Default always shows; the Studio won't let it be hidden either.
 */
export function shownTemplates(v: GalleryVisibility): TemplateManifest[] {
  return GALLERY_TEMPLATES.filter((t) => t.id === v.defaultTemplateId || !v.disabledTemplates.includes(t.id));
}

/** "Real estate" → "real-estate", for section anchors. */
export function categorySlug(category: TemplateCategory): string {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/** Gallery sections in the studio library's category order; empty categories are left out. */
export function galleryByCategory(
  templates: readonly TemplateManifest[] = GALLERY_TEMPLATES,
): { category: TemplateCategory; slug: string; templates: TemplateManifest[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    slug: categorySlug(category),
    templates: templates.filter((t) => t.category === category),
  })).filter((group) => group.templates.length > 0);
}

/** Other templates in the same category, for "More like this", from `pool` (the designs on show). */
export function relatedTemplates(t: TemplateManifest, limit = 4, pool: readonly TemplateManifest[] = GALLERY_TEMPLATES): TemplateManifest[] {
  return pool.filter((other) => other.category === t.category && other.id !== t.id).slice(0, limit);
}

const FEATURES: [keyof TemplateManifest["supports"], string][] = [
  ["coverPhoto", "Cover photo"],
  ["bookingCta", "Booking button with its own label"],
  ["booking", "Booking link"],
  ["hours", "Opening hours"],
  ["statusChip", "Status badge, like “Open today”"],
  ["serviceChips", "List of services"],
  ["serviceAreas", "Service areas"],
  ["expertiseChips", "Industries and expertise"],
  ["taglines", "Tagline under the logo"],
  ["event", "Event date with a live countdown"],
  ["translations", "English and Filipino, with a language switch"],
  ["idCard", "Employee ID card"],
  ["orgChartTree", "Team chart"],
  ["photoTags", "Labels on album photos"],
  ["stackRows", "Tech stack table"],
  ["githubActivity", "GitHub activity graph"],
  ["promptDemo", "Chat-style introduction"],
];

/** What every card has, whichever template it uses (PRODUCT.md, public card sections). */
export const EVERY_CARD = [
  "Call, message and email buttons",
  "Messages by SMS, WhatsApp, Viber or Messenger",
  "Save to contacts in one tap",
  "Photo album",
  "Map with directions",
  "Social links",
  "Opens from an NFC tap, a QR code or a link",
];

/** What this template can show beyond the basics every card has, in plain words. */
export function templateFeatures(t: TemplateManifest): string[] {
  const list = FEATURES.filter(([key]) => t.supports[key]).map(([, label]) => label);
  // A booking button with its own label already covers the plain booking link.
  return t.supports.bookingCta ? list.filter((label) => label !== "Booking link") : list;
}

/** The sample card shown on the template's page. Its people and businesses are made up. */
export function sampleCard(t: TemplateManifest): CardBundle {
  return getPreview(t.id);
}

/** Credits for the openly licensed photos on the sample card, in the order they appear. */
export function sampleCredits(bundle: CardBundle): PhotoCredit[] {
  const urls = [bundle.card.backgroundPhotoUrl, bundle.card.agentPhotoUrl, ...bundle.photos.map((p) => p.url)];
  const seen = new Set<string>();
  const credits: PhotoCredit[] = [];
  for (const url of urls) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const credit = creditFor(url);
    if (credit) credits.push(credit);
  }
  return credits;
}

/** The still picture of a template's sample card (scripts/template-posters.mjs). Not under /templates: that path is the gallery's. */
export function posterSrc(id: string): string {
  return `/posters/${id}.webp`;
}
