/**
 * Structured data for search engines (schema.org JSON-LD), rendered on the server.
 * "<" is escaped so no value can close the script tag (Next's JSON-LD guide).
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** "Tapik › Templates › Keepsake": the trail Google can show instead of the address. Last item: the page itself. */
export function breadcrumbs(site: string, trail: [name: string, path?: string][]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      ...(path !== undefined ? { item: `${site}${path}` } : {}),
    })),
  };
}
