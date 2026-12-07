import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/brand";

/**
 * /robots.txt. The studio, the client portal, invites and the API are private
 * (their pages are noindex too); everything else, the home page and published
 * cards (/c/…), may be crawled.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/portal", "/invite", "/api/", "/design/preview"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
