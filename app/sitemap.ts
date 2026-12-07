import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/brand";

/**
 * /sitemap.xml: Tapik's own pages. Client cards (/c/…) stay crawlable through
 * links but aren't listed here; listing them would push clients' names into
 * search results, which is the client's call, not ours.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 }];
}
