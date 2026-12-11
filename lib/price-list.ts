/**
 * The public price list (/pricing). Prices are the admin's (Settings → Templates & pricing), read
 * through templatePricing: the same rule the payment Functions charge by, so the page always shows
 * what a client pays. Only gallery templates are listed, minus the ones the admin hid from clients.
 * The settings themselves are read by lib/services/public-pricing.ts.
 */
import { templatePricing, type PricingSettings } from "@/lib/entitlements";
import { GALLERY_TEMPLATES } from "@/lib/gallery";
import { PRICING } from "@/lib/pricing";
import type { PricingOverrides } from "@/lib/types";
import type { TemplateManifest } from "@/templates/types";

/** What the page needs from the admin's settings. */
export type PublicPricing = PricingSettings & { disabledTemplates: string[] };

export type PriceList = {
  /** The Default first, then any template the admin made free. */
  included: TemplateManifest[];
  /** Paid templates grouped by price, cheapest first. */
  paid: { price: number; templates: TemplateManifest[] }[];
};

export function priceList(s: PublicPricing): PriceList {
  const shown = GALLERY_TEMPLATES.filter((t) => t.id === s.defaultTemplateId || !s.disabledTemplates.includes(t.id));
  const included: TemplateManifest[] = [];
  const byPrice = new Map<number, TemplateManifest[]>();
  for (const t of shown) {
    const p = templatePricing(t.id, s);
    if (p.tier === "free") included.push(t);
    else if (p.price && p.price > 0) byPrice.set(p.price, [...(byPrice.get(p.price) ?? []), t]);
  }
  included.sort((a, b) => Number(b.id === s.defaultTemplateId) - Number(a.id === s.defaultTemplateId));
  return {
    included,
    paid: [...byPrice].sort(([a], [b]) => a - b).map(([price, templates]) => ({ price, templates })),
  };
}

/** Counts only: how many designs are included, and how many sit at each price, cheapest first. */
export type PriceListShape = { included: number; groups: number[] };

export function priceListShape(list: PriceList): PriceListShape {
  return { included: list.included.length, groups: list.paid.map((g) => g.templates.length) };
}

/**
 * The list's shape under the code's defaults (lib/pricing.ts), drawn by the loading skeleton so the
 * page barely moves when the admin's list arrives. Use the counts only, never these prices: the admin's
 * may differ, and a price on the page must be the one the client is charged.
 */
export const DEFAULT_PRICE_SHAPE: PriceListShape = priceListShape(
  priceList({ defaultTemplateId: PRICING.defaultTemplateId, overrides: {}, disabledTemplates: [] }),
);

/** Keeps only well-formed overrides from the stored settings, so a bad value never shows as a price. */
export function cleanOverrides(raw: unknown): PricingOverrides {
  const out: PricingOverrides = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const o = value as { tier?: unknown; price?: unknown } | null;
    if (o?.tier === "free") out[id] = { tier: "free" };
    else if (o?.tier === "paid") {
      const price = Number.isInteger(o.price) && (o.price as number) > 0 ? (o.price as number) : undefined;
      out[id] = price ? { tier: "paid", price } : { tier: "paid" };
    }
  }
  return out;
}
