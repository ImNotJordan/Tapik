/**
 * The audience pages (/for/…): one page per kind of business, each with the gallery templates that
 * suit it. Every claim here must be something the card really does today: when a sentence names a
 * template or a feature, list it in `ids` / `feature` (or `uses` on a pick) and scripts/test-gallery.ts
 * checks the template still supports it. No prices until the owner confirms them, and no made-up
 * numbers, clients or reviews (PRODUCT.md).
 */
import { AUDIENCE_LINKS, type AudienceSlug } from "@/lib/audience-links";
import { GALLERY_TEMPLATES } from "@/lib/gallery";
import type { TemplateManifest } from "@/templates/types";

export type SupportKey = keyof TemplateManifest["supports"];

/** A template suggested for this audience, and why, in the audience's own terms. */
export type AudiencePick = { id: string; why: string; uses?: SupportKey[] };

/** Something a visitor can do from the card. `ids`: the templates the sentence names. */
export type AudienceJob = { title: string; body: string; ids?: string[]; feature?: SupportKey };

export type AudiencePage = {
  slug: AudienceSlug;
  /** Short name, for the breadcrumb and the footer. */
  label: string;
  /** Search title; the site adds " · Tapik". */
  title: string;
  h1: string;
  description: string;
  lede: string;
  picksHeading: string;
  picks: AudiencePick[];
  jobsHeading: string;
  /** Six each: the page shows them in rows of three (two on tablets). */
  jobs: AudienceJob[];
  askHeading: string;
  askText: string;
  /** Fills in "What do you need?" in Message us. */
  askNote: string;
};

type Content = Omit<AudiencePage, "slug" | "label">;

const UPDATE_NOTE = "The card opens a web page, so";

const CONTENT: Record<AudienceSlug, Content> = {
  "real-estate-agents": {
    title: "NFC business cards for real estate agents in the Philippines",
    h1: "NFC business cards for real estate agents",
    description:
      "One tap on your card opens your page: buyers call or Viber you, save your number, see the property photos and find your office. Designs for brokers and agents in the Philippines.",
    lede: "Hand a buyer your card at the viewing. One tap with their phone opens your page: they can call or message you, save your number, look through the photos and find your office. There is nothing for them to download.",
    picksHeading: "Designs for agents and brokers",
    picks: [
      { id: "keepsake", why: "Opens as the card they just tapped: your photo, name and PRC licence number, with your details below." },
      { id: "place-first", why: "A photo of the property fills the first screen, with you and your Call, Message and Save buttons over it.", uses: ["coverPhoto"] },
      { id: "split-hero", why: "For clients who open your link on a laptop: the photo stays on the left while your details scroll.", uses: ["coverPhoto"] },
      {
        id: "dalawang-wika",
        why: "For clients who prefer Filipino: your title, quote and bio switch language at a tap, with a booking button first.",
        uses: ["translations", "bookingCta"],
      },
    ],
    jobsHeading: "What buyers can do from your card",
    jobs: [
      { title: "Reach you on the app they use", body: "Call is one tap. Messages go by SMS, WhatsApp, Viber or Messenger, whichever you choose." },
      { title: "Keep your number", body: "Save Contact puts your name, number, email and office address in their phone, so they can find you after the open house." },
      {
        title: "See the property",
        body: "Listing photos go in the photo album. Place First and Split Hero open on a full photo of the place.",
        ids: ["place-first", "split-hero"],
        feature: "coverPhoto",
      },
      {
        title: "Check your licence",
        body: "Keepsake, Split Hero and Dalawang Wika show your PRC licence number under your name.",
        ids: ["keepsake", "split-hero", "dalawang-wika"],
      },
      { title: "Find the office or the site", body: "A map with directions to your office, showroom or model house." },
      {
        title: "Get your latest details",
        body: `${UPDATE_NOTE} a new number, new photos or a new office show up on the next tap. The card in their wallet stays the same.`,
      },
    ],
    askHeading: "Not sure which design?",
    askText: "Tell us what you sell and where, and we will suggest one.",
    askNote: "I'm a real estate agent and I'd like a Tapik card.",
  },

  "clinics-and-doctors": {
    title: "NFC business cards for doctors and clinics in the Philippines",
    h1: "NFC business cards for doctors and clinics",
    description:
      "One tap opens your clinic's page: patients book the next appointment, check clinic hours, call or message the clinic and find it on the map. For doctors, dentists and therapists in the Philippines.",
    lede: "Give patients your card at the end of a visit. One tap with their phone opens your page: your clinic hours, a button to book the next appointment, and the clinic on a map. There is nothing for them to download.",
    picksHeading: "Designs for clinics",
    picks: [
      {
        id: "clinic-calm",
        why: "Book an appointment as the main button, clinic hours in a table and your services as a list.",
        uses: ["booking", "hours", "serviceChips"],
      },
      {
        id: "dalawang-wika",
        why: "For patients who prefer Filipino: your title, quote and bio switch language at a tap, with a booking button first.",
        uses: ["translations", "bookingCta"],
      },
      { id: "bilingual", why: "Every label on the card in English and Filipino, with a switch at the top for the patient." },
      { id: "keepsake", why: "Your photo, name and PRC licence number on a card that looks like the one in their hand." },
    ],
    jobsHeading: "What patients can do from your card",
    jobs: [
      {
        title: "Book the next appointment",
        body: "Clinic Calm puts Book an appointment first. It opens the booking page or form you already use.",
        ids: ["clinic-calm"],
        feature: "booking",
      },
      {
        title: "Check clinic hours",
        body: "Clinic Calm shows your hours in a table with today marked, and says Open now or Closed now by Philippine time.",
        ids: ["clinic-calm"],
        feature: "hours",
      },
      {
        title: "See what you treat",
        body: "Clinic Calm and Dalawang Wika list your services: check-ups, cleanings, therapy sessions, whatever you offer.",
        ids: ["clinic-calm", "dalawang-wika"],
        feature: "serviceChips",
      },
      { title: "Know who they will see", body: "Your PRC licence number under your name, and the clinic's doctors and staff as a team list." },
      { title: "Find the clinic", body: "A map with directions, and the building, floor and room in your address." },
      {
        title: "Get your latest details",
        body: `${UPDATE_NOTE} new clinic hours or a new address show up on the next tap. The card they already have stays the same.`,
      },
    ],
    askHeading: "Not sure which design?",
    askText: "Tell us about your clinic and how patients book, and we will suggest one.",
    askNote: "I run a clinic and I'd like a Tapik card.",
  },

  "cafes-and-restaurants": {
    title: "NFC cards for cafés and restaurants in the Philippines",
    h1: "NFC cards for cafés and restaurants",
    description:
      "One tap opens your shop's page: open or closed right now, photos of what you serve, Messenger for orders and a map. For cafés, bakeries, carinderias and restaurants in the Philippines.",
    lede: "Leave cards at the counter or hand one over with the order. One tap with a phone opens your shop's page: whether you are open, what you serve, and how to find you. There is nothing for customers to download.",
    picksHeading: "Designs for cafés and restaurants",
    picks: [
      { id: "sunny-counter", why: "Says Open now or Closed now from your hours, with a photo collage of the shop and the crew in a row.", uses: ["hours"] },
      { id: "opening-night", why: "For an opening: a live countdown to the day, then Reserve a table first.", uses: ["event", "bookingCta"] },
      { id: "place-first", why: "A photo of the place fills the first screen, so customers know the storefront when they arrive.", uses: ["coverPhoto"] },
      { id: "event-promo", why: "For a promo, a bazaar stall or a seasonal menu: the date set big, a countdown and Add to calendar.", uses: ["event"] },
    ],
    jobsHeading: "What customers can do from your card",
    jobs: [
      {
        title: "See if you are open",
        body: "Sunny Counter says Open now or Closed now by Philippine time, with your hours for the week below.",
        ids: ["sunny-counter"],
        feature: "hours",
      },
      { title: "See what you serve", body: "Photos of your dishes, your menu board and your counter go in the photo album." },
      {
        title: "Order or reserve by message",
        body: "Messages go by Messenger, Viber, WhatsApp or SMS, whichever you choose. Opening Night puts Reserve a table first.",
        ids: ["opening-night"],
        feature: "bookingCta",
      },
      { title: "Find you", body: "A map with directions to the shop, for customers coming for the first time." },
      { title: "Follow you", body: "Links to your Facebook page, Instagram and TikTok." },
      {
        title: "Get your latest details",
        body: `${UPDATE_NOTE} a new dish, new hours or a new branch show up on the next tap. The cards already out there stay the same.`,
      },
    ],
    askHeading: "Not sure which design?",
    askText: "Tell us about your place and how customers order, and we will suggest one.",
    askNote: "I run a café or restaurant and I'd like a Tapik card.",
  },

  "churches-and-community-groups": {
    title: "NFC cards for churches and community groups in the Philippines",
    h1: "NFC cards for churches and community groups",
    description:
      "One tap opens your community's page: the Mass and gathering schedule, the next event, ministries, the office's number and a map. For parishes, churches, barangays and organizations in the Philippines.",
    lede: "Give the card to visitors, new members and volunteers. One tap with a phone opens your community's page: when you gather, what is coming up, who to call and how to get there. There is nothing for them to download.",
    picksHeading: "Designs for churches and communities",
    picks: [
      {
        id: "faith-community",
        why: "Set like a parish bulletin: the Mass and gathering schedule, your ministries and the next gathering.",
        uses: ["hours", "serviceChips", "event"],
      },
      { id: "event-promo", why: "For a fiesta, a bazaar or a fundraiser: the date set big, a live countdown and Add to calendar.", uses: ["event"] },
      { id: "bilingual", why: "Every label on the card in English and Filipino, for barangays and groups that serve both." },
    ],
    jobsHeading: "What members and visitors can do from the card",
    jobs: [
      {
        title: "Check the schedule",
        body: "Faith & Community turns your hours into a Mass and gatherings table, with today marked.",
        ids: ["faith-community"],
        feature: "hours",
      },
      {
        title: "Save the next gathering",
        body: "Faith & Community and Event / Promo call out the next fiesta, retreat or outreach with its date, a countdown and Add to calendar.",
        ids: ["faith-community", "event-promo"],
        feature: "event",
      },
      {
        title: "Find a ministry",
        body: "Faith & Community lists your ministries by name, so a newcomer sees where they can help.",
        ids: ["faith-community"],
        feature: "serviceChips",
      },
      { title: "Reach the office", body: "Call or message the parish or church office, or send an email." },
      { title: "Find the church", body: "A map with directions, for visitors and new families." },
      {
        title: "Get your latest details",
        body: `${UPDATE_NOTE} a new Holy Week schedule or a new office number shows up on the next tap. The cards already given out stay the same.`,
      },
    ],
    askHeading: "Not sure which design?",
    askText: "Tell us about your community, and we will suggest one.",
    askNote: "I'd like a Tapik card for our church or community group.",
  },
};

export const AUDIENCE_PAGES: AudiencePage[] = AUDIENCE_LINKS.map(({ slug, label }) => ({ slug, label, ...CONTENT[slug] }));

export function audiencePage(slug: string): AudiencePage | undefined {
  return AUDIENCE_PAGES.find((a) => a.slug === slug);
}

/**
 * The page's picks among `shown` (the designs on show; every gallery template if not given). A pick that has
 * left the gallery is skipped (and fails the test); one the admin hid is skipped until it is shown again.
 */
export function audienceTemplates(
  a: AudiencePage,
  shown: readonly TemplateManifest[] = GALLERY_TEMPLATES,
): { t: TemplateManifest; why: string }[] {
  return a.picks.flatMap((p) => {
    const t = shown.find((s) => s.id === p.id);
    return t ? [{ t, why: p.why }] : [];
  });
}
