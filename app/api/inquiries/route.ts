/**
 * Public messages: "Message us" notes from the landing page, and a card's contact form
 * (POST with `slug`; the card's owner is emailed and Studio > Messages keeps a copy).
 * POST is open to the site itself. GET and PATCH are admin-only.
 * Firebase mode stores them in Firestore. Mock mode tells the browser to keep
 * them locally, because there is no shared database.
 */
import { NextResponse, type NextRequest } from "next/server";
import type { Inquiry } from "@/lib/inquiries";
import { isFirebaseMode } from "@/lib/services/mode";
import { getServerSession } from "@/lib/services/session.server";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 5;
const hits = new Map<string, number[]>();

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.nextUrl.host;
  } catch {
    return false;
  }
}

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_HITS) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** One line: control characters (newlines included) become spaces, so it is safe in an email subject or header. */
function line(value: unknown, max: number): string {
  return clean(typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ") : value, max);
}

function contactOk(value: string): boolean {
  if (value.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

async function requireAdmin() {
  const session = await getServerSession();
  if (!session || session.role !== "admin") return null;
  return session;
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many messages. Try again in a few minutes." }, { status: 429 });

  let body: { name?: unknown; contact?: unknown; note?: unknown; website?: unknown; slug?: unknown; topic?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "The message didn't send. Try again." }, { status: 400 });
  }

  // A filled honeypot is a bot. Pretend it worked.
  if (clean(body.website, 200)) return NextResponse.json({ ok: true });

  const name = line(body.name, 80);
  const contact = line(body.contact, 120);
  if (name.length < 2) return NextResponse.json({ error: "Add your name." }, { status: 400 });
  if (!contactOk(contact)) return NextResponse.json({ error: "Add an email or a mobile number." }, { status: 400 });
  if (body.slug !== undefined) return cardMessage(body.slug, { name, contact, note: clean(body.note, 1000), topic: line(body.topic, 40) });
  const note = clean(body.note, 500);

  if (!isFirebaseMode) return NextResponse.json({ ok: true, stored: "local" });

  const id = crypto.randomUUID();
  try {
    const { adminDb } = await import("@/lib/firebase/admin");
    const { COL } = await import("@/lib/firebase/model");
    await adminDb().collection(COL.inquiries).doc(id).set({
      name,
      contact,
      note,
      seen: false,
      createdAt: new Date(),
    });
  } catch (error) {
    console.error("[inquiries] save failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "The message didn't send. Try again." }, { status: 500 });
  }

  // Messages are the priority alert: email every studio admin. A mail failure still keeps the message.
  try {
    const { emailAdminsAboutInquiry } = await import("@/lib/inquiry-mail");
    await emailAdminsAboutInquiry({ id, name, contact, note });
  } catch (error) {
    console.error("[inquiries] email failed", error instanceof Error ? error.message : error);
  }
  return NextResponse.json({ ok: true });
}

/** A card's contact form. Only a published card with the form switched on takes messages. */
async function cardMessage(rawSlug: unknown, input: { name: string; contact: string; note: string; topic: string }) {
  if (typeof rawSlug !== "string" || !/^[a-z0-9-]{1,80}$/.test(rawSlug)) return NextResponse.json({ error: "This card isn't taking messages." }, { status: 400 });
  if (input.note.length < 2) return NextResponse.json({ error: "Add a message." }, { status: 400 });
  // Demo mode: the card may only exist in this browser, so the browser keeps the message.
  if (!isFirebaseMode) return NextResponse.json({ ok: true, stored: "local" });

  const { getCardBySlug } = await import("@/lib/services/public-cards");
  const card = (await getCardBySlug(rawSlug))?.card;
  const form = card?.inquiryForm;
  if (!card || card.status !== "published" || !form?.enabled || card.hiddenSections.includes("inquiry")) {
    return NextResponse.json({ error: "This card isn't taking messages right now." }, { status: 404 });
  }
  // Only the card's own options count; anything else is dropped, not stored.
  const topic = form.topics?.includes(input.topic) ? input.topic : "";

  const id = crypto.randomUUID();
  try {
    const { adminDb } = await import("@/lib/firebase/admin");
    const { COL } = await import("@/lib/firebase/model");
    await adminDb()
      .collection(COL.inquiries)
      .doc(id)
      .set({
        name: input.name,
        contact: input.contact,
        note: input.note,
        ...(topic ? { topic } : {}),
        cardId: card.id,
        cardName: card.name,
        cardSlug: card.slug,
        seen: false,
        createdAt: new Date(),
      });
  } catch (error) {
    console.error("[inquiries] card message save failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "The message didn't send. Try again." }, { status: 500 });
  }

  // The message is saved; a mail failure doesn't lose it (Studio > Messages has it).
  try {
    const { cardInquiryRecipient, emailCardOwnerAboutInquiry } = await import("@/lib/inquiry-mail");
    const to = await cardInquiryRecipient(card.id, card.email);
    if (to) {
      await emailCardOwnerAboutInquiry({ id, to, cardName: card.name, cardSlug: card.slug, name: input.name, contact: input.contact, topic, topicLabel: form.topicLabel, note: input.note });
    }
  } catch (error) {
    console.error("[inquiries] card message email failed", error instanceof Error ? error.message : error);
  }
  return NextResponse.json({ ok: true });
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Sign in to Tapik Studio." }, { status: 401 });
  if (!isFirebaseMode) return NextResponse.json({ inquiries: [], stored: "local" });

  const { adminDb } = await import("@/lib/firebase/admin");
  const { COL } = await import("@/lib/firebase/model");
  const snap = await adminDb().collection(COL.inquiries).orderBy("createdAt", "desc").limit(100).get();
  const inquiries: Inquiry[] = snap.docs.map((doc) => {
    const data = doc.data();
    const created = data.createdAt as { toDate?: () => Date } | undefined;
    return {
      id: doc.id,
      name: String(data.name ?? ""),
      contact: String(data.contact ?? ""),
      note: String(data.note ?? ""),
      ...(typeof data.topic === "string" ? { topic: data.topic } : {}),
      ...(typeof data.cardId === "string" ? { cardId: data.cardId, cardName: String(data.cardName ?? "") } : {}),
      seen: data.seen === true,
      createdAt: created?.toDate?.().toISOString() ?? "",
    };
  });
  return NextResponse.json({ inquiries });
}

export async function PATCH(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  if (!(await requireAdmin())) return NextResponse.json({ error: "Sign in to Tapik Studio." }, { status: 401 });

  let body: { id?: unknown; seen?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "That didn't save." }, { status: 400 });
  }
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: "That message is missing." }, { status: 400 });
  if (!isFirebaseMode) return NextResponse.json({ ok: true, stored: "local" });

  const { adminDb } = await import("@/lib/firebase/admin");
  const { COL } = await import("@/lib/firebase/model");
  await adminDb().collection(COL.inquiries).doc(body.id).update({ seen: body.seen === true });
  return NextResponse.json({ ok: true });
}
