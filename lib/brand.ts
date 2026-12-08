/**
 * The product's own brand: the single source of truth for its name and lines.
 * No component hardcodes the product name; read it from here.
 *
 * Not to be confused with WORKSPACE (lib/mock/workspace.ts), the admin's own
 * company that makes cards for its clients, or with client brands inside templates.
 */
export const BRAND = {
  name: "Tapik",
  tagline: "Your business card, one tap away.",
  poweredBy: "Powered by Tapik",
  domain: "tapik.online", // production domain
  /**
   * The business inbox (the Gmail account that also sends client emails). Public: the client
   * portal's "email us" links, the home page's structured data, and the last-resort recipient
   * of new messages when no admin email is set.
   */
  supportEmail: "tapiccard@gmail.com",
  adminAppName: "Tapik Studio", // what the admin side is called
  clientAppName: "Tapik", // what clients see in their portal
  // Public business details, for search engines (the home page's structured data).
  facebookUrl: "https://www.facebook.com/profile.php?id=61596702688762",
  city: "Zamboanga City", // city only: no street address is published
} as const;

/** Production origin: "https://tapik.online". */
export const BRAND_ORIGIN = `https://${BRAND.domain}`;

/**
 * Origin for absolute links in page metadata (canonical, Open Graph, sitemap, robots).
 * NEXT_PUBLIC_SITE_URL overrides it; production builds (Vercel previews included,
 * so search engines see one site) default to the brand domain.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? BRAND_ORIGIN : "http://localhost:3000")).replace(/\/$/, "");

/**
 * A placeholder link on the product domain, for display in mock emails and
 * previews (`brandUrl("/invite/abc")` → "https://tapik.online/invite/abc").
 * Links the demo has to open stay on the current origin (see publicCardUrl, inviteUrl).
 */
export function brandUrl(path = "/"): string {
  return `${BRAND_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
}

/** A company name that isn't just Tapik itself (when clients deal with Tapik directly, there's no "via"). */
function otherCompany(company?: string | null): string | null {
  const c = company?.trim();
  return c && c.toLowerCase() !== BRAND.name.toLowerCase() ? c : null;
}

/** Sender name in emails: "[Admin company] via Tapik", or just "Tapik". */
export function emailSenderName(company?: string | null): string {
  const c = otherCompany(company);
  return c ? `${c} via ${BRAND.name}` : BRAND.name;
}

/** Email footer line: "Sent by Tapik on behalf of [Admin company]." */
export function emailSentOnBehalf(company?: string | null): string {
  const c = otherCompany(company);
  return c ? `Sent by ${BRAND.name} on behalf of ${c}.` : `Sent by ${BRAND.name}.`;
}
