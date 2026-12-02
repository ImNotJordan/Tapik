/**
 * Public "Message us" notes from the landing page.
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

  let body: { name?: unknown; contact?: unknown; note?: unknown; website?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "The message didn't send. Try again." }, { status: 400 });
  }

  // A filled honeypot is a bot. Pretend it worked.
  if (clean(body.website, 200)) return NextResponse.json({ ok: true });

  const name = clean(body.name, 80);
  const contact = clean(body.contact, 120);
  const note = clean(body.note, 500);
  if (name.length < 2) return NextResponse.json({ error: "Add your name." }, { status: 400 });
  if (!contactOk(contact)) return NextResponse.json({ error: "Add an email or a mobile number." }, { status: 400 });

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
