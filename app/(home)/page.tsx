import type { Metadata } from "next";
import { Landing, type ReelCard } from "@/components/home/landing";
import { BRAND } from "@/lib/brand";
import { creditFor } from "@/lib/mock/credits";
import { SEED_CARDS } from "@/lib/mock/seed";
import "@/components/home/landing.css";

// The share picture is ./opengraph-image.tsx, kept in this route group so client cards never inherit it.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: BRAND.name,
    title: `${BRAND.name}: ${BRAND.tagline}`,
    description: "Digital business cards that open from an NFC tap, a QR code or a link. Made in Zamboanga City.",
  },
  twitter: { card: "summary_large_image" },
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
    <Landing cards={CARDS.filter((card) => published.has(card.slug))} />
  );
}
