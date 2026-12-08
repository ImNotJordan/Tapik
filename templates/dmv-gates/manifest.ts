import type { TemplateManifest } from "../types";

/** DMV Gates. A showroom card: rust bar, navy type, a gate photo, then Free estimate. */
export const manifest: TemplateManifest = {
  id: "dmv-gates",
  name: "DMV Gates",
  category: "Corporate",
  tags: ["gates", "security", "contractor", "showroom", "estimate"],
  description: "A rust bar with the phone, the company logo, a full-width gate photo, and a Free estimate button. Featured products sit in a row of three under the photo.",
  bestFor: "Gate makers, fence companies, and security contractors who sell a finished install.",
  fonts: { heading: "IBM Plex Sans", body: "IBM Plex Sans", mono: "IBM Plex Mono" },
  fontPairingId: "boardroom",
  themes: [
    { id: "showroom", name: "Showroom", tokens: { background: "#FFFFFF", onBackground: "#1A2744", surface: "#F7F4EF", text: "#1A2744", primary: "#8C3030", onPrimary: "#FFFFFF", accent: "#8A6930" } },
    { id: "night", name: "Night gate", tokens: { background: "#142033", onBackground: "#F6F3EC", surface: "#1C2C44", text: "#F6F3EC", primary: "#E7C98A", onPrimary: "#1A2744", accent: "#E7C98A" } },
    { id: "stone", name: "Stone", tokens: { background: "#F3EFE6", onBackground: "#1C1915", surface: "#FFFFFF", text: "#1C1915", primary: "#1E3A5F", onPrimary: "#FFFFFF", accent: "#8C3030" } },
  ],
  defaultSectionOrder: ["about", "photos", "quote", "map", "contact", "socials"],
  supports: { coverPhoto: true, orgChartTree: false, booking: true, bookingCta: true, serviceChips: true, photoTags: true },
  traits: ["Rust bar with the phone number", "Gate photo, then a Free estimate button", "Featured products, then Book your appointment"],
  photoShape: "square",
  accent: { on: "background", use: "mark" },
  buttonShape: "square",
  buttonFill: "solid",
  popularity: 24,
  addedAt: "2026-11-17",
  isNew: true,
  clientMade: true, // a real business in the sample: not in the public gallery
};
