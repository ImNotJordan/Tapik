import "server-only";

/**
 * Sales data in Firestore, through the Admin SDK. Browsers never read or write
 * these collections directly: no Firestore rule matches prospects/ or
 * salesSuppressions/, and settings/sales is admin-read only.
 *
 *   prospects/{id}                 a business, its pitch, its stage, who did what
 *   salesSuppressions/{sha256}     Do not contact (outlives the prospect)
 *   settings/sales                 sender details
 */
import { createHash } from "node:crypto";
import type { DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import { COL, SETTINGS, decode } from "@/lib/firebase/model";
import type { z } from "zod";
import { CONTACTED, EMPTY_SENDER, fixLinks, senderInput, validEmail, type importRow, type Prospect, type SenderDetails, type Stage } from "./shared";

async function db(): Promise<Firestore> {
  const { adminDb } = await import("@/lib/firebase/admin");
  return adminDb();
}

const prospects = (fs: Firestore) => fs.collection(COL.prospects);

function toProspect(doc: DocumentSnapshot): Prospect {
  const d = decode<Partial<Prospect>>(doc.data() ?? {});
  return {
    id: doc.id,
    name: d.name ?? "",
    category: d.category ?? "Other",
    email: d.email ?? "",
    phone: d.phone ?? "",
    address: d.address ?? "",
    source: d.source ?? "",
    status: d.status ?? "new",
    subject: d.subject ?? "",
    body: d.body ?? "",
    notes: d.notes ?? "",
    createdAt: d.createdAt ?? "",
    updatedAt: d.updatedAt ?? "",
    ...(d.sentAt ? { sentAt: d.sentAt } : {}),
    ...(d.approvedAt ? { approvedAt: d.approvedAt } : {}),
    ...(d.resendId ? { resendId: d.resendId } : {}),
    ...(d.sentFrom ? { sentFrom: d.sentFrom } : {}),
  };
}

async function fresh(fs: Firestore, ids: string[]): Promise<Prospect[]> {
  if (!ids.length) return [];
  return (await fs.getAll(...ids.map((id) => prospects(fs).doc(id)))).filter((s) => s.exists).map(toProspect);
}

/* ---------------------------------------------------------------- reads */

export async function listProspects(): Promise<Prospect[]> {
  const fs = await db();
  const snap = await prospects(fs).limit(5000).get();
  const list = snap.docs.map(toProspect);

  // Drafts written before the domain switch link to tapik.vercel.app: point them at tapik.online.
  // Only unsent drafts; what was already sent stays a true record. Runs once per draft.
  const stale = list.filter((p) => !CONTACTED.includes(p.status) && (fixLinks(p.subject) !== p.subject || fixLinks(p.body) !== p.body));
  if (stale.length) {
    const batch = fs.batch();
    for (const p of stale) {
      p.subject = fixLinks(p.subject);
      p.body = fixLinks(p.body);
      batch.update(prospects(fs).doc(p.id), { subject: p.subject, body: p.body, linksFixedAt: new Date() });
    }
    await batch.commit();
  }
  return list.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

/** Names and emails already in the list, so a web search can skip and flag them. */
export async function knownBusinesses(): Promise<{ names: string[]; emails: Set<string> }> {
  const snap = await prospects(await db()).select("name", "email").limit(5000).get();
  const names: string[] = [];
  const emails = new Set<string>();
  for (const d of snap.docs) {
    const name = String(d.get("name") ?? "").trim();
    const email = String(d.get("email") ?? "").trim().toLowerCase();
    if (name) names.push(name);
    if (email) emails.add(email);
  }
  return { names, emails };
}

export async function getProspects(ids: string[]): Promise<Prospect[]> {
  return fresh(await db(), [...new Set(ids)]);
}

export async function getSender(): Promise<SenderDetails> {
  const snap = await (await db()).collection(COL.settings).doc(SETTINGS.sales).get();
  const parsed = senderInput.safeParse({ ...EMPTY_SENDER, ...(snap.data() ?? {}) });
  return parsed.success ? parsed.data : EMPTY_SENDER;
}

/* --------------------------------------------------------------- writes */

export async function saveSender(sender: SenderDetails, uid: string, { onlyIfMissing = false } = {}): Promise<void> {
  const ref = (await db()).collection(COL.settings).doc(SETTINGS.sales);
  if (onlyIfMissing && (await ref.get()).exists) return;
  await ref.set({ ...sender, updatedAt: new Date(), updatedBy: uid });
}

/** New prospects, skipping any email already in the list (or twice in this batch). */
export async function addProspects(rows: z.infer<typeof importRow>[], uid: string): Promise<{ created: Prospect[]; skippedDuplicate: number }> {
  const fs = await db();
  const existing = await prospects(fs).select("email").get();
  const known = new Set(existing.docs.map((d) => String(d.get("email") ?? "")).filter(Boolean));
  const now = new Date();
  const ids: string[] = [];
  let skippedDuplicate = 0;
  let batch = fs.batch();
  let pending = 0;
  for (const r of rows) {
    if (r.email && known.has(r.email)) {
      skippedDuplicate++;
      continue;
    }
    if (r.email) known.add(r.email);
    // A pitch arriving as New is waiting for approval; Waiting for approval without a pitch is New.
    const status: Stage = r.status === "new" && r.body ? "drafted" : r.status === "drafted" && !r.body ? "new" : r.status;
    const ref = prospects(fs).doc();
    batch.set(ref, { ...r, status, createdAt: now, updatedAt: now, createdBy: uid });
    ids.push(ref.id);
    // Firestore batches hold up to 500 writes.
    if (++pending === 450) {
      await batch.commit();
      batch = fs.batch();
      pending = 0;
    }
  }
  if (pending) await batch.commit();
  return { created: await fresh(fs, ids), skippedDuplicate };
}

const emailKey = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

export type PatchResult = { prospect: Prospect } | { error: [number, string] };

/**
 * Edit fields or move the stage. Typing a pitch for a New prospect makes it
 * Waiting for approval. Do not contact blocks the address (it outlives the
 * prospect); moving it out of Do not contact on purpose lifts the block.
 */
export async function patchProspect(id: string, patch: { subject?: string; body?: string; notes?: string; status?: Stage }, uid: string): Promise<PatchResult> {
  const fs = await db();
  const ref = prospects(fs).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { error: [404, "That prospect was removed."] };
  const current = toProspect(snap);
  const update: Record<string, unknown> = { ...patch, updatedAt: new Date(), updatedBy: uid };
  if (patch.body?.trim() && !patch.status && current.status === "new") update.status = "drafted";
  const next = (update.status as Stage | undefined) ?? current.status;
  if (next === "sent" && current.status !== "sent") update.sentAt = new Date();
  const block = current.email ? fs.collection(COL.salesSuppressions).doc(emailKey(current.email)) : null;
  if (block && next === "no") await block.set({ email: current.email, at: new Date(), by: uid });
  else if (block && current.status === "no" && next !== "no") await block.delete();
  await ref.update(update);
  return { prospect: toProspect(await ref.get()) };
}

/** After a mail-merge export. Skips Do not contact and anyone already marked sent. */
export async function markSent(ids: string[], uid: string): Promise<Prospect[]> {
  const fs = await db();
  const snaps = await fs.getAll(...[...new Set(ids)].map((id) => prospects(fs).doc(id)));
  const now = new Date();
  const batch = fs.batch();
  const marked: string[] = [];
  for (const s of snaps) {
    if (!s.exists || s.get("status") === "no" || s.get("status") === "sent") continue;
    batch.update(s.ref, { status: "sent", sentAt: now, updatedAt: now, updatedBy: uid, sentVia: "mail-merge" });
    marked.push(s.id);
  }
  if (marked.length) await batch.commit();
  return fresh(fs, marked);
}

/** A pitch Claude wrote. Someone already contacted keeps their stage. */
export async function savePitch(p: Prospect, pitch: { subject: string; body: string }, uid: string): Promise<Prospect> {
  const fs = await db();
  const ref = prospects(fs).doc(p.id);
  const status: Stage = CONTACTED.includes(p.status) ? p.status : "drafted";
  await ref.update({ ...pitch, status, updatedAt: new Date(), updatedBy: uid, draftedBy: "claude" });
  return toProspect(await ref.get());
}

/* ----------------------------------------------------------------- send */

/** A send claimed this long ago and never finished is treated as abandoned. */
const CLAIM_MS = 2 * 60 * 1000;

/**
 * Claim one prospect for sending, in a transaction, so two tabs can't email
 * the same person at once. Refuses Do not contact (stage or blocked address),
 * anyone already contacted, and missing email addresses.
 */
export async function claimSend(id: string): Promise<{ prospect: Prospect } | { error: [number, string] }> {
  const fs = await db();
  const ref = prospects(fs).doc(id);
  const claim = await fs.runTransaction(async (tx): Promise<{ prospect: Prospect } | { error: [number, string] }> => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { error: [404, "That prospect was removed."] };
    const p = toProspect(snap);
    if (p.status === "no") return { error: [409, "This business asked not to be contacted. Nothing was sent."] };
    if (CONTACTED.includes(p.status)) return { error: [409, "Already contacted. Nothing was sent."] };
    if (!validEmail(p.email)) return { error: [409, "This business has no valid email address."] };
    const block = await tx.get(fs.collection(COL.salesSuppressions).doc(emailKey(p.email)));
    if (block.exists) return { error: [409, "This address is on the Do not contact list. Nothing was sent."] };
    const claimedAt = (snap.get("sendClaimedAt") as { toMillis?: () => number } | null | undefined)?.toMillis?.() ?? 0;
    if (Date.now() - claimedAt < CLAIM_MS) return { error: [409, "This pitch is already being sent."] };
    tx.update(ref, { sendClaimedAt: new Date() });
    return { prospect: p };
  });
  return claim;
}

export async function completeSend(id: string, sent: { subject: string; body: string; resendId: string; sentFrom: string }, uid: string): Promise<Prospect> {
  const ref = prospects(await db()).doc(id);
  const now = new Date();
  await ref.update({ ...sent, status: "sent", sentAt: now, approvedAt: now, approvedBy: uid, sendClaimedAt: null, updatedAt: now });
  return toProspect(await ref.get());
}

/** The send failed for sure: let the admin try again right away. */
export async function releaseSend(id: string): Promise<void> {
  await prospects(await db()).doc(id).update({ sendClaimedAt: null });
}
