import "server-only";

/**
 * The designs the public pages may show: the gallery minus the ones the admin hid from clients
 * (Studio → Templates). The settings are the ones /pricing reads, from the same cache
 * (lib/services/public-pricing.ts): no extra Firestore reads, and a design hidden or shown again in
 * Studio reaches the public pages within about 15 minutes, like a price change.
 * Firebase mode reads at request time (connection()), never during the build, so call this inside
 * <Suspense>. Mock mode has nothing to wait for, and the list is part of the prerendered page.
 */
import { connection } from "next/server";
import { shownTemplates } from "@/lib/gallery";
import type { TemplateManifest } from "@/templates/types";
import { isFirebaseMode } from "./mode";
import { getPublicPricing } from "./public-pricing";

export async function getShownTemplates(): Promise<TemplateManifest[]> {
  if (isFirebaseMode) await connection();
  return shownTemplates(await getPublicPricing());
}
