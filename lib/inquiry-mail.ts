import "server-only";

import { BRAND } from "@/lib/brand";
import { COL, SETTINGS } from "@/lib/firebase/model";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Studio admins who should get a new-message email. Messages are the priority alert, so this sends unless an admin turned messages off. */
async function recipients(): Promise<string[]> {
  const { adminDb } = await import("@/lib/firebase/admin");
  const db = adminDb();
  const found = new Set<string>();
  const admins = await db.collection(COL.admins).get();
  for (const doc of admins.docs) {
    const email = doc.get("email");
    if (typeof email !== "string" || doc.get("notify.messages") === false) continue;
    const address = email.trim().toLowerCase();
    if (address.includes("@")) found.add(address);
  }
  if (found.size === 0) {
    const configured = (await db.collection(COL.settings).doc(SETTINGS.private).get()).get("adminEmail");
    if (typeof configured === "string" && configured.includes("@")) found.add(configured.trim().toLowerCase());
  }
  if (found.size === 0) found.add(BRAND.supportEmail);
  return [...found];
}

/**
 * Queue the priority email for a new public message. sendMail (functions) delivers mail/{id}.
 * A repeated id does not send twice.
 */
export async function emailAdminsAboutInquiry(input: { id: string; name: string; contact: string; note: string }): Promise<void> {
  const to = await recipients();
  if (to.length === 0) return;
  const { adminDb } = await import("@/lib/firebase/admin");
  const base = (process.env.APP_BASE_URL || "https://tapik.online").replace(/\/$/, "");
  const href = `${base}/admin/inquiries`;
  const note = input.note.trim();
  const lines = [
    `${input.name} sent a message from the Tapik page.`,
    `Contact: ${input.contact}`,
    note ? `Message: ${note}` : "They didn't add a note.",
  ];
  const text = [...lines, "", `Open Messages in Tapik Studio: ${href}`].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#fff"><div style="max-width:520px;margin:0 auto">${lines
    .map((t) => `<p style="margin:0 0 16px;font:16px/1.5 system-ui,sans-serif;color:#1d2220">${esc(t)}</p>`)
    .join("")}<p style="margin:8px 0 24px"><a href="${esc(href)}" style="display:inline-block;padding:14px 24px;border-radius:8px;background:#1d5c48;color:#fff;font:600 16px system-ui,sans-serif;text-decoration:none">Open Messages</a></p></div></body></html>`;
  const replyTo = input.contact.includes("@") ? input.contact : undefined;
  try {
    await adminDb().collection(COL.mail).doc(`inquiry_${input.id}`).create({
      to: to.join(", "),
      ...(replyTo ? { replyTo } : {}),
      message: { subject: `New message: ${input.name}`, text, html },
      createdAt: new Date(),
    });
  } catch (error) {
    const code = (error as { code?: number | string }).code;
    if (code === 6 || code === "already-exists") return;
    throw error;
  }
}

/**
 * Who gets a card's contact-form messages: the card's public Email, else the client's account
 * email. A studio-only card with no Email has nobody, and the form refuses messages (they are
 * never stored, so there would be nowhere for them to go).
 */
export async function cardInquiryRecipient(cardId: string, cardEmail: string | undefined): Promise<string | null> {
  const own = cardEmail?.trim().toLowerCase();
  if (own && own.includes("@")) return own;
  const { adminDb } = await import("@/lib/firebase/admin");
  const db = adminDb();
  const clientId = (await db.collection(COL.cards).doc(cardId).get()).get("clientId");
  if (typeof clientId !== "string" || !clientId) return null;
  const email = (await db.collection(COL.clients).doc(clientId).get()).get("email");
  return typeof email === "string" && email.includes("@") ? email.trim().toLowerCase() : null;
}

/** Queue the email for a card's contact form. Replying answers the visitor when they left an email. */
export async function emailCardOwnerAboutInquiry(input: {
  id: string;
  to: string;
  cardName: string;
  cardSlug: string;
  name: string;
  contact: string;
  topic?: string;
  topicLabel?: string;
  note: string;
}): Promise<void> {
  const { adminDb } = await import("@/lib/firebase/admin");
  const { publicCardUrlFor } = await import("@/lib/services/card-utils");
  const href = publicCardUrlFor(input.cardSlug);
  const byEmail = input.contact.includes("@");
  const lines = [
    `${input.name} sent a message from your card.`,
    `${byEmail ? "Email" : "Mobile"}: ${input.contact}`,
    ...(input.topic ? [`${input.topicLabel || "Topic"}: ${input.topic}`] : []),
    `Message: ${input.note}`,
    byEmail ? `Reply to this email to answer ${input.name}.` : `Call or text ${input.name} to answer.`,
  ];
  const text = [...lines, "", `Sent from the contact form on ${href}`].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#fff"><div style="max-width:520px;margin:0 auto">${lines
    .map((t) => `<p style="margin:0 0 16px;font:16px/1.5 system-ui,sans-serif;color:#1d2220;white-space:pre-line">${esc(t)}</p>`)
    .join("")}<p style="margin:24px 0 0;font:13px/1.5 system-ui,sans-serif;color:#5b625f">Sent from the contact form on <a href="${esc(href)}" style="color:#5b625f">${esc(input.cardName)}’s ${esc(BRAND.name)} card</a>.</p></div></body></html>`;
  try {
    await adminDb().collection(COL.mail).doc(`cardInquiry_${input.id}`).create({
      to: input.to,
      ...(byEmail ? { replyTo: input.contact } : {}),
      message: { subject: `New message from your card: ${input.name}`, text, html },
      // The client's lead, not ours: sendMail erases the addresses and the message once it has tried to send.
      eraseAfterSend: true,
      createdAt: new Date(),
    });
  } catch (error) {
    const code = (error as { code?: number | string }).code;
    if (code === 6 || code === "already-exists") return;
    throw error;
  }
}
