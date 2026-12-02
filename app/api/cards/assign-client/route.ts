/**
 * Attach a client to a card that already exists.
 * The card can be published and viewed first. This runs when they agree.
 */
import { NextResponse, type NextRequest } from "next/server";
import { templatePricing, type PricingSettings } from "@/lib/entitlements";
import { COL, encode, SETTINGS } from "@/lib/firebase/model";
import { PRICING } from "@/lib/pricing";
import { isFirebaseMode } from "@/lib/services/mode";
import { getServerSession } from "@/lib/services/session.server";

const DAY = 86_400_000;

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Sign in to Tapik Studio." }, { status: 401 });
  if (!isFirebaseMode) return NextResponse.json({ error: "This studio is keeping cards in the browser." }, { status: 400 });

  let body: { cardId?: unknown; client?: { name?: unknown; email?: unknown; phone?: unknown; company?: unknown }; permissions?: { clientCanPublish?: unknown; requireReview?: unknown }; unlock?: { paid?: unknown; reference?: unknown; reason?: unknown } };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Their details didn’t save. Try again." }, { status: 400 });
  }

  const cardId = clean(body.cardId, 128);
  const name = clean(body.client?.name, 120);
  const email = clean(body.client?.email, 254).toLowerCase();
  const phone = clean(body.client?.phone, 40);
  const company = clean(body.client?.company, 120);
  if (!/^[A-Za-z0-9_-]+$/.test(cardId)) return NextResponse.json({ error: "That card is missing." }, { status: 400 });
  if (name.length < 2) return NextResponse.json({ error: "Add the client’s name." }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "That email doesn’t look right." }, { status: 400 });

  const permissions = {
    clientCanPublish: body.permissions?.clientCanPublish === true,
    requireReview: body.permissions?.requireReview !== false,
  };
  const unlock = body.unlock && typeof body.unlock === "object"
    ? { paid: body.unlock.paid === true, reference: clean(body.unlock.reference, 120), reason: clean(body.unlock.reason, 500) }
    : undefined;

  try {
    const { adminDb } = await import("@/lib/firebase/admin");
    const { FieldValue } = await import("firebase-admin/firestore");
    const db = adminDb();
    const now = new Date();
    const clientId = `cl_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const inviteId = `inv_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

    const result = await db.runTransaction(async (tx) => {
      const cardRef = db.collection(COL.cards).doc(cardId);
      const entRef = db.collection(COL.entitlements).doc(cardId);
      const dup = email ? tx.get(db.collection(COL.clients).where("email", "==", email).limit(1)) : null;
      const [card, pricingSnap, ent, existing] = await Promise.all([
        tx.get(cardRef),
        tx.get(db.collection(COL.settings).doc(SETTINGS.pricing)),
        tx.get(entRef),
        dup,
      ]);
      if (!card.exists) return { error: "That card doesn't exist anymore.", status: 404 };
      if (card.get("clientId")) return { error: "This card already has a client.", status: 409 };
      if (existing && !existing.empty) return { error: `${email} already has a card. Find them in Clients.`, status: 409 };

      tx.update(cardRef, {
        clientId,
        permissions,
        updatedAt: FieldValue.serverTimestamp(),
        lastEditedBy: session.uid,
      });
      tx.set(db.collection(COL.clients).doc(clientId), {
        ...encode({ id: clientId, name, email, phone: phone || undefined, company: company || undefined, status: "invited", cardId }),
        invitedAt: now,
        authUid: null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (email) {
        tx.set(db.collection(COL.invites).doc(inviteId), {
          ...encode({ id: inviteId, clientId, cardId, status: "draft" }),
          tokenHash: null,
          createdAt: now,
          expiresAt: new Date(now.getTime() + PRICING.inviteValidDays * DAY),
        });
      }

      const templateId = card.get("templateId") as string | undefined;
      const pricingDoc = pricingSnap.data() as Partial<PricingSettings> | undefined;
      const pricing: PricingSettings = { defaultTemplateId: pricingDoc?.defaultTemplateId ?? "keepsake", overrides: pricingDoc?.overrides ?? {} };
      const price = templateId ? templatePricing(templateId, pricing) : null;
      if (templateId && price?.tier === "paid" && !price.isDefault) {
        const unlocked = (ent.get("unlockedTemplateIds") as string[] | undefined) ?? [];
        if (!unlocked.includes(templateId)) {
          tx.set(entRef, { unlockedTemplateIds: [...unlocked, templateId], updatedAt: FieldValue.serverTimestamp() }, { merge: true });
          const at = now.toISOString();
          tx.set(db.collection(COL.templateRequests).doc(`tr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`), encode({
            clientId,
            cardId,
            templateId,
            price: price.price ?? 0,
            currency: "PHP",
            status: unlock?.paid ? "paid" : "approved",
            requestedAt: at,
            resolvedAt: at,
            byAdmin: true,
            ...(unlock?.paid ? { paidAmount: price.price ?? 0, paymentRef: unlock.reference || undefined } : { compReason: unlock?.reason || "The client agreed to this card." }),
          }));
        }
      }
      return { ok: true as const };
    });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ clientId, inviteId: email ? inviteId : null, name, email });
  } catch (error) {
    console.error("[assign-client] failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Their details didn’t save. Try again." }, { status: 500 });
  }
}
