/**
 * Tests for the public template gallery (lib/gallery.ts). Run: npm run test:gallery
 * 1. Templates made for one client stay out of it; the parish sample names no real parish.
 * 2. Every gallery template has a sample card of its own and a poster picture.
 * 3. Category anchors are unique, and every template sits in exactly one section.
 * 4. Audience pages (/for/…) only suggest gallery templates, and only claim what those templates support.
 * 5. The price list (/pricing) shows what clients are charged, from the admin's settings. While it loads, a
 *    skeleton in the default list's shape shows, with no prices.
 * 6. /how-it-works names no prices and keeps to the owner's answers on payment and renewal.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AUDIENCE_LINKS } from "../lib/audience-links";
import { templatePricing } from "../lib/entitlements";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PriceSkeleton } from "../components/home/price-skeleton";
import { DEFAULT_PRICE_SHAPE, cleanOverrides, priceList, priceListShape, type PublicPricing } from "../lib/price-list";
import { FAQ, HOW_DESCRIPTION, HOW_TITLE, ORDER_STEPS, TAP_STEPS } from "../lib/how-it-works";
import { PRICING } from "../lib/pricing";
import { AUDIENCE_PAGES, audiencePage, audienceTemplates } from "../lib/audiences";
import { GALLERY_TEMPLATES, categorySlug, galleryByCategory, galleryTemplate, posterSrc, relatedTemplates, sampleCredits, templateFeatures } from "../lib/gallery";
import { CATEGORIES, TEMPLATES } from "../templates/registry";
import { TEMPLATE_PREVIEWS } from "../templates/previews";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("client-made templates are not in the gallery", () => {
  const clientMade = TEMPLATES.filter((t) => t.clientMade).map((t) => t.id);
  assert.ok(clientMade.includes("dmv-gates") && clientMade.includes("hyacinth-executive"));
  for (const id of clientMade) assert.equal(galleryTemplate(id), undefined, id);
});

test("the parish sample is in the gallery and names no real parish", () => {
  assert.ok(galleryTemplate("faith-community"));
  // It once named San Isidro Labrador Parish, Pulilan: a real parish, with an invented priest and links.
  const text = JSON.stringify(TEMPLATE_PREVIEWS["faith-community"]);
  for (const real of ["San Isidro", "sanisidro", "Pulilan"]) assert.ok(!text.includes(real), real);
});

test("no sample card borrows the Tala brand", () => {
  // Dalawang Wika and Boardroom once used "Tala", a real Philippine lending brand, for a financial adviser and an
  // insurer. They are now Masinop Life Advisors and Tanglaw Insurance Group.
  for (const [id, preview] of Object.entries(TEMPLATE_PREVIEWS)) assert.doesNotMatch(JSON.stringify(preview), /\btala\b|tala(life|insurance)/i, id);
  assert.doesNotMatch(fs.readFileSync(path.join(process.cwd(), "public/mock/dalawang-wika/logo.svg"), "utf8"), /\btala\b/i);
});

test("unknown ids are not in the gallery", () => {
  assert.equal(galleryTemplate("nope"), undefined);
  assert.equal(galleryTemplate(""), undefined);
});

test("every gallery template has its own sample card", () => {
  for (const t of GALLERY_TEMPLATES) {
    const bundle = TEMPLATE_PREVIEWS[t.id];
    assert.ok(bundle, `${t.id} has no preview`);
    assert.equal(bundle.card.templateId, t.id, `${t.id}'s preview renders another template`);
  }
});

test("every gallery template has a poster (scripts/template-posters.ts)", () => {
  const missing = GALLERY_TEMPLATES.filter((t) => !fs.existsSync(path.join("public", posterSrc(t.id)))).map((t) => t.id);
  assert.deepEqual(missing, [], `no poster for: ${missing.join(", ")}`);
});

test("category anchors are unique", () => {
  const slugs = CATEGORIES.map(categorySlug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(categorySlug("Real estate"), "real-estate");
});

test("every gallery template sits in exactly one section", () => {
  const listed = galleryByCategory().flatMap((g) => g.templates.map((t) => t.id));
  assert.equal(listed.length, GALLERY_TEMPLATES.length);
  assert.equal(new Set(listed).size, listed.length);
  for (const g of galleryByCategory()) assert.ok(g.templates.length > 0, `${g.category} is empty`);
});

test("related templates share the category and never include the template itself", () => {
  for (const t of GALLERY_TEMPLATES) {
    for (const r of relatedTemplates(t)) {
      assert.notEqual(r.id, t.id);
      assert.equal(r.category, t.category);
      assert.ok(galleryTemplate(r.id), `${r.id} is not in the gallery`);
    }
  }
});

test("a booking button replaces the plain booking link in the feature list", () => {
  for (const t of GALLERY_TEMPLATES) {
    const f = templateFeatures(t);
    if (t.supports.bookingCta) assert.ok(!f.includes("Booking link"), t.id);
  }
});

test("photo credits are listed once each", () => {
  for (const t of GALLERY_TEMPLATES) {
    const urls = sampleCredits(TEMPLATE_PREVIEWS[t.id]).map((c) => c.url);
    assert.equal(new Set(urls).size, urls.length, t.id);
  }
});

test("every audience link has a page, and the slugs are unique and URL-safe", () => {
  assert.equal(AUDIENCE_PAGES.length, AUDIENCE_LINKS.length);
  const slugs = AUDIENCE_PAGES.map((a) => a.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const slug of slugs) assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, slug);
  assert.equal(audiencePage("nope"), undefined);
  assert.equal(audiencePage("real-estate-agents")?.label, "Real estate agents");
});

test("audience pages suggest only gallery templates, each once, and what they claim is supported", () => {
  for (const a of AUDIENCE_PAGES) {
    const ids = a.picks.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `${a.slug}: a template is suggested twice`);
    assert.ok(ids.length >= 3, `${a.slug}: fewer than 3 designs`);
    assert.equal(audienceTemplates(a).length, ids.length, `${a.slug}: suggests a template that is not in the gallery`);
    for (const p of a.picks) {
      const t = galleryTemplate(p.id)!;
      for (const key of p.uses ?? []) assert.ok(t.supports[key], `${a.slug}: ${p.id} does not support ${key}`);
    }
  }
});

test("audience sentences that name a template list it, and it supports the feature", () => {
  for (const a of AUDIENCE_PAGES) {
    for (const job of a.jobs) {
      const named = GALLERY_TEMPLATES.filter((t) => job.body.includes(t.name)).map((t) => t.id);
      assert.deepEqual([...(job.ids ?? [])].sort(), named.sort(), `${a.slug} / ${job.title}: ids and named templates differ`);
      for (const id of job.ids ?? []) {
        const t = galleryTemplate(id);
        assert.ok(t, `${a.slug} / ${job.title}: ${id} is not in the gallery`);
        if (job.feature) assert.ok(t.supports[job.feature], `${a.slug} / ${job.title}: ${id} does not support ${job.feature}`);
      }
    }
  }
});

test("audience copy has no prices or figures (not confirmed) and fits search results", () => {
  for (const a of AUDIENCE_PAGES) {
    const text = JSON.stringify(a);
    assert.doesNotMatch(text, /₱|PHP\s?\d|\bprices?\b|\bfree\b|\d+\s?%|\bdiscount/i, a.slug);
    assert.equal(a.jobs.length, 6, `${a.slug}: ${a.jobs.length} jobs leave a gap in the rows of three`);
    assert.ok(a.title.length <= 65, `${a.slug}: title is ${a.title.length} characters`);
    assert.ok(a.description.length >= 120 && a.description.length <= 210, `${a.slug}: description is ${a.description.length} characters`);
  }
});

const BASE: PublicPricing = { defaultTemplateId: "keepsake", overrides: {}, disabledTemplates: [] };
const listedIds = (l: ReturnType<typeof priceList>) => [...l.included, ...l.paid.flatMap((g) => g.templates)].map((t) => t.id);

test("the price list shows every gallery template once, the Default first and included", () => {
  const list = priceList(BASE);
  const ids = listedIds(list);
  assert.equal(ids.length, GALLERY_TEMPLATES.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(list.included[0]?.id, "keepsake");
  for (const t of TEMPLATES.filter((x) => x.clientMade)) assert.ok(!ids.includes(t.id), `${t.id} is client-made`);
});

test("prices are the ones clients are charged (templatePricing), cheapest group first", () => {
  const list = priceList(BASE);
  assert.deepEqual(
    list.paid.map((g) => g.price),
    [...new Set(list.paid.map((g) => g.price))].sort((a, b) => a - b),
  );
  for (const g of list.paid) for (const t of g.templates) assert.equal(templatePricing(t.id, BASE).price, g.price, t.id);
  assert.deepEqual(list.paid.map((g) => g.price), [PRICING.standardPrice, PRICING.proPrice]);
});

test("the admin's overrides, Default and hidden templates change the price list", () => {
  const list = priceList({ defaultTemplateId: "folio", overrides: { landmark: { tier: "paid", price: 249 }, reel: { tier: "free" } }, disabledTemplates: ["commit", "folio"] });
  assert.equal(list.included[0].id, "folio", "the Default stays listed even when hidden");
  assert.ok(list.included.some((t) => t.id === "reel"));
  assert.ok(!list.included.some((t) => t.id === "keepsake"), "keepsake is paid once it isn't the Default");
  assert.deepEqual(list.paid[0], { price: 249, templates: [galleryTemplate("landmark")] });
  assert.ok(!listedIds(list).includes("commit"), "a template hidden from clients isn't offered");
});

test("stored overrides are cleaned before they reach the page", () => {
  assert.deepEqual(
    cleanOverrides({ a: { tier: "paid", price: 350 }, b: { tier: "paid", price: -5 }, c: { tier: "paid", price: "99" }, d: { tier: "free", price: 10 }, e: { tier: "gold" }, f: null }),
    { a: { tier: "paid", price: 350 }, b: { tier: "paid" }, c: { tier: "paid" }, d: { tier: "free" } },
  );
  assert.deepEqual(cleanOverrides(undefined), {});
  assert.deepEqual(cleanOverrides("nope"), {});
});

test("the pricing skeleton has the default list's shape, and no prices or names", () => {
  const defaults = priceList({ defaultTemplateId: PRICING.defaultTemplateId, overrides: {}, disabledTemplates: [] });
  assert.deepEqual(DEFAULT_PRICE_SHAPE, priceListShape(defaults));
  assert.ok(DEFAULT_PRICE_SHAPE.included >= 1 && DEFAULT_PRICE_SHAPE.groups.length >= 1);

  const html = renderToStaticMarkup(createElement(PriceSkeleton));
  // The only words are for screen readers; the bars themselves are hidden from them.
  assert.equal(html.replace(/<[^>]+>/g, ""), "Loading prices…");
  assert.match(html, /<div aria-hidden="true">/);
  assert.equal(html.match(/class="sk-tile"/g)?.length, DEFAULT_PRICE_SHAPE.included);
  assert.equal(html.match(/sk-row-name/g)?.length, DEFAULT_PRICE_SHAPE.groups.reduce((a, b) => a + b, 0));

  // Another shape draws its own counts, and a list with nothing included draws no tile row.
  const other = renderToStaticMarkup(createElement(PriceSkeleton, { shape: { included: 0, groups: [2, 1] } }));
  assert.equal(other.match(/class="sk-tile"/g), null);
  assert.equal(other.match(/sk-row-name/g)?.length, 3);
});

test("how-it-works names no prices, keeps to the owner's answers and fits search results", () => {
  const text = JSON.stringify({ TAP_STEPS, ORDER_STEPS, FAQ });
  // Prices come from the admin and live on /pricing.
  assert.doesNotMatch(text, /₱|PHP\s?\d|\d+\s?%|\bdiscount/i);
  // Owner, 2026-12-10: the card isn't paid by GCash, and there is no renewal fee (but no "forever" promise either).
  assert.doesNotMatch(text, /gcash|forever|lifetime|unlimited/i);
  assert.equal(new Set(FAQ.map((f) => f.q)).size, FAQ.length);
  assert.equal(TAP_STEPS.length % 4, 0, "steps sit in rows of four");
  assert.equal(ORDER_STEPS.length % 4, 0, "steps sit in rows of four");
  assert.ok(HOW_TITLE.length <= 65, `title is ${HOW_TITLE.length} characters`);
  assert.ok(HOW_DESCRIPTION.length >= 120 && HOW_DESCRIPTION.length <= 210, `description is ${HOW_DESCRIPTION.length} characters`);
});

console.log(`\n${passed} passed (${GALLERY_TEMPLATES.length} templates in the gallery, ${AUDIENCE_PAGES.length} audience pages)`);
