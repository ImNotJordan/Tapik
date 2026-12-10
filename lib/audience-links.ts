/**
 * The audience pages (/for/…), in the order the footer lists them. Kept apart from their copy
 * (lib/audiences.ts) so the footer, a client component, only ships these few words.
 */
export const AUDIENCE_LINKS = [
  { slug: "real-estate-agents", label: "Real estate agents" },
  { slug: "clinics-and-doctors", label: "Clinics and doctors" },
  { slug: "cafes-and-restaurants", label: "Cafés and restaurants" },
  { slug: "churches-and-community-groups", label: "Churches and community groups" },
] as const;

export type AudienceSlug = (typeof AUDIENCE_LINKS)[number]["slug"];
