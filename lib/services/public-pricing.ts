import "server-only";

/**
 * The admin's template prices for the public /pricing page.
 * Mock mode: the mock database's settings. Firebase mode: settings/pricing and settings/library,
 * read with the Admin SDK (visitors' browsers never load Firebase) and cached: two document reads
 * every 15 minutes at most, so a price change shows on the page within about that long.
 * Never read during the build: the page asks for these at request time (connection()).
 */
import { cacheLife, cacheTag } from "next/cache";
import { cleanOverrides, type PublicPricing } from "@/lib/price-list";
import { PRICING } from "@/lib/pricing";
import { SEED_PRICING } from "@/lib/mock/clients";
import { SEED_LIBRARY } from "@/lib/mock/seed";
import { isFirebaseMode } from "./mode";

export const pricingTag = "pricing";

async function readSettings(): Promise<PublicPricing> {
  "use cache";
  cacheTag(pricingTag);
  cacheLife({ stale: 300, revalidate: 900, expire: 86_400 });
  const [{ adminDb }, { COL, SETTINGS }] = await Promise.all([import("@/lib/firebase/admin"), import("@/lib/firebase/model")]);
  const settings = adminDb().collection(COL.settings);
  const [pricing, library] = await Promise.all([settings.doc(SETTINGS.pricing).get(), settings.doc(SETTINGS.library).get()]);
  const defaultTemplateId = pricing.get("defaultTemplateId");
  const disabled = library.get("disabledTemplates");
  return {
    // Same fallback as the payment Functions (functions/src/unlocks.ts).
    defaultTemplateId: typeof defaultTemplateId === "string" ? defaultTemplateId : PRICING.defaultTemplateId,
    overrides: cleanOverrides(pricing.get("overrides")),
    disabledTemplates: Array.isArray(disabled) ? disabled.filter((id): id is string => typeof id === "string") : [],
  };
}

export async function getPublicPricing(): Promise<PublicPricing> {
  if (!isFirebaseMode) {
    return { defaultTemplateId: SEED_LIBRARY.defaultTemplateId, overrides: SEED_PRICING, disabledTemplates: SEED_LIBRARY.disabledTemplates };
  }
  const { primeFederatedToken } = await import("@/lib/firebase/admin");
  await primeFederatedToken();
  return readSettings();
}
