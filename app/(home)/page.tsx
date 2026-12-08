import type { Metadata } from "next";
import { Landing, type ReelCard } from "@/components/home/landing";
import { BRAND, SITE_URL } from "@/lib/brand";
import { creditFor } from "@/lib/mock/credits";
import { SEED_CARDS } from "@/lib/mock/seed";
import "@/components/home/landing.css";

// What people type into Google; the tagline stays the h1 and the share preview's title.
const DESCRIPTION = `NFC and QR digital business cards for businesses across the Philippines. One tap opens your page: call, message, save the contact. Made in ${BRAND.city}.`;

// The share picture is ./opengraph-image.tsx, kept in this route group so client cards never inherit it.
export const metadata: Metadata = {
  title: { absolute: `${BRAND.name}: NFC & Digital Business Cards in the Philippines` },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: BRAND.name,
    title: `${BRAND.name}: ${BRAND.tagline}`,
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

// Tells search engines who runs the site (schema.org). No street address: city only.
// The logo is the square Tapik mark (scripts/make-icons.mjs); Google wants 112px or more.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: BRAND.name,
      inLanguage: "en-PH",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/brand/tapik-icon-512.png`,
      description: DESCRIPTION,
      email: BRAND.supportEmail,
      sameAs: [BRAND.facebookUrl],
      address: { "@type": "PostalAddress", addressLocality: BRAND.city, addressCountry: "PH" },
      areaServed: { "@type": "Country", name: "Philippines" },
    },
  ],
};

function frame(src: string, alt: string) {
  const credit = creditFor(src);
  return { src, alt, credit: credit?.credit ?? "", page: credit?.page ?? "" };
}

const CARDS: ReelCard[] = [
  {
    slug: "carmela-reyes-tan",
    name: "Carmela Reyes-Tan",
    title: "Licensed Real Estate Broker",
    company: "Tan & Ocampo Realty",
    quote: "I sell homes the way I’d want my own sold: honestly, and never in a hurry.",
    logo: "/mock/realty/logo.svg",
    frames: [
      frame("/mock/realty/swimming-pool-tran-le-xuan-villa-01.jpg", "Swimming pool in a landscaped garden"),
      frame("/mock/realty/modern-luxury-living-room-with-kitchen-interior.jpg", "Modern kitchen with wood paneling"),
      frame("/mock/realty/cebu-business-park-condominium-09-09-2022.jpg", "Condominium tower behind palm trees"),
    ],
  },
  {
    slug: "joel-mercado",
    name: "Joel Mercado",
    title: "Operations Manager",
    company: "Pasig Freight Lines",
    quote: "If it left our warehouse, I know where it is.",
    logo: "/mock/freight/logo.svg",
    frames: [frame("/mock/freight/manila-international-container-terminal-cranes-manila-01.jpg", "Orange container cranes over the harbor")],
  },
  {
    slug: "kapehan-sa-calle-real",
    name: "Lia Soriano",
    title: "Owner",
    company: "Kapehan sa Calle Real",
    quote: "Pandesal from the oven at six, barako in the cup by seven.",
    logo: "/mock/cafe/logo.svg",
    frames: [frame("/mock/cafe/pinoy-pandesal.jpg", "Pandesal rolls beside a cup of coffee")],
  },
];

export default function Home() {
  const published = new Set(SEED_CARDS.filter((card) => card.status === "published").map((card) => card.slug));
  return (
    <>
      {/* "<" escaped so no value can close the script tag (Next's JSON-LD guide). */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <Landing cards={CARDS.filter((card) => published.has(card.slug))} />
    </>
  );
}
