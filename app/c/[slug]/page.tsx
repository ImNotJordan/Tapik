import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { getCardBySlug, getSlugRedirect, listPublishedSlugs } from "@/lib/services/public-cards";
import { PublicCard } from "@/components/card/public-card";
import { SEED_CARDS } from "@/lib/mock/seed";

// The sample cards (the landing page links to them) are made-up people, some with invented licence
// numbers. They open for anyone but stay out of search results. Matched by card id, so a real client
// who happens to share a sample's name or link is still indexed.
const SAMPLE_CARD_IDS = new Set(SEED_CARDS.map((card) => card.id));

export async function generateStaticParams() {
  return (await listPublishedSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const bundle = await getCardBySlug(slug);
  if (!bundle) return { title: { absolute: "Card not available" }, robots: { index: false } };
  const { card } = bundle;
  const subtitle = [card.title, card.company].filter(Boolean).join(", ");
  // The client's card, not ours: "[Owner] · [Company]", never the product name.
  const title = [card.name, card.company].filter(Boolean).join(" · ");
  return {
    title: { absolute: title },
    description: subtitle || `${card.name}’s digital business card`,
    // One address per card, however it was opened (NFC tap, QR code, a link with tracking added).
    alternates: { canonical: `/c/${slug}` },
    robots: SAMPLE_CARD_IDS.has(card.id) ? { index: false, follow: true } : undefined,
    openGraph: {
      url: `/c/${slug}`,
      title,
      description: subtitle,
      images: card.backgroundPhotoUrl ? [{ url: card.backgroundPhotoUrl }] : undefined,
    },
    twitter: { card: card.backgroundPhotoUrl ? "summary_large_image" : "summary" },
  };
}

export default async function CardPage({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const bundle = await getCardBySlug(slug);
  if (!bundle) {
    // A card that moved to a new link: forward old QR codes and NFC cards.
    const moved = await getSlugRedirect(slug);
    if (moved) permanentRedirect(`/c/${moved}`);
  }
  return <PublicCard slug={slug} serverBundle={bundle} />;
}
