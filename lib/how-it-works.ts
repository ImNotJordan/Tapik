import { BRAND } from "@/lib/brand";

/**
 * Copy for /how-it-works. Product claims are checked against the code: the chip holds only the
 * card's link (share panel, writeNfcTag), cards open in the browser, every card has the EVERY_CARD
 * buttons, clients edit through the portal and per card either publish or wait for review, and a
 * design added later is paid with the InstaPay QR inside the portal.
 *
 * Decision (owner, 2026-12-10): no yearly or monthly fee; the card is paid by bank transfer or
 * InstaPay, Maya, or cash on pickup or meet-up (not GCash); pickup or meet-up in the city, a
 * courier in the city, or a courier anywhere in the Philippines; about 1 to 3 days. Change these
 * only when the owner does. No prices here: they come from the admin and live on /pricing.
 */

export type HowStep = { title: string; body: string };
export type HowFaq = { q: string; a: string; link?: { href: string; label: string } };

export const HOW_TITLE = "How NFC business cards work";
export const HOW_DESCRIPTION = `How a ${BRAND.name} NFC business card works: a tap or a QR scan opens your page, with no app needed. How to order, pay and get your card in ${BRAND.city} or anywhere in the Philippines.`;

export const TAP_STEPS: HowStep[] = [
  {
    title: "They tap your card",
    body: "They hold your card near their phone: the top of an iPhone, or the back of most Android phones.",
  },
  {
    title: "Your page opens",
    body: "It opens in their browser, with no app to install. A phone without NFC can scan your QR code or open your link.",
  },
  {
    title: "They reach you",
    body: "They call, message you on Viber, WhatsApp or Messenger, save you to their contacts in one tap, or get directions.",
  },
  {
    title: "You keep it current",
    body: "The card holds only your page's link. Change your number or photos, and the same card shows the update.",
  },
];

export const ORDER_STEPS: HowStep[] = [
  {
    title: "Message us",
    body: "Tell us your name, your business and how people should reach you. We will send you a price for the card.",
  },
  {
    title: "Pick a design",
    body: "One design is included with every card. Other designs are a one-time price per card, and color themes are free.",
  },
  {
    title: "Pay",
    body: "By bank transfer or InstaPay, Maya, or cash when you pick up your card or meet us.",
  },
  {
    title: "Get your card",
    body: `We set up your page and send you a link to check it. Your card is usually ready in about 1 to 3 days in ${BRAND.city}.`,
  },
];

export const FAQ: HowFaq[] = [
  {
    q: "Does the other person need an app?",
    a: "No. Your page opens in their phone's browser, like any website.",
  },
  {
    q: "Which phones can read the card?",
    a: "iPhone XR and newer, and most Android phones with NFC turned on. Most phones can also scan your QR code with the camera.",
  },
  {
    q: "Does the card need charging?",
    a: "No. The chip has no battery: the phone powers it for the moment of the tap.",
  },
  {
    q: "What does the chip store?",
    a: "Only the link to your page. Your number, photos and other details live on the page, so you can change them without touching the card.",
  },
  {
    q: "Can I change my details later?",
    a: "Yes. You get your own sign-in to update your details, photos and links. Depending on your card, changes go live right away or after a quick check from us.",
  },
  {
    q: "How much does it cost?",
    a: "One design is included with every card. Other designs are a one-time price per card, and color themes are free. For the card itself and delivery, message us and we will send you a price.",
    link: { href: "/pricing", label: "See design prices" },
  },
  {
    q: "Is there a yearly or monthly fee?",
    a: "No. You pay once for your card, and once for any other design you choose. There is no renewal fee to keep your page online.",
  },
  {
    q: "How do I pay?",
    a: "By bank transfer or InstaPay, Maya, or cash when you pick up your card or meet us. A design you add later is paid in your account, with our InstaPay QR.",
  },
  {
    q: "How do I get my card?",
    a: `Pick it up or meet us in ${BRAND.city}, have it sent by courier within the city, or by courier anywhere in the Philippines. Ask us the delivery cost to your area.`,
  },
  {
    q: "How long does it take?",
    a: `Usually about 1 to 3 days in ${BRAND.city}. Courier delivery outside the city adds the courier's shipping time.`,
  },
];
