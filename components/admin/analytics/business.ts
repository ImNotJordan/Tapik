/**
 * Payments, clients and cards for the Analytics screen, computed from the data
 * the studio already keeps in sync (useDB). Pure functions: easy to check.
 */
import type { MockDB } from "@/lib/mock";
import { hasUnpublishedChanges } from "@/lib/services/cards";
import { dayKey, lastDays } from "@/lib/telemetry";
import type { TemplateRequest } from "@/lib/types";

const DAY_MS = 86_400_000;

function inRange(iso: string | undefined, since: number): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= since;
}

/** Start of the first day in the range (Philippine time), as a timestamp. */
export function rangeStart(days: number, now = Date.now()): number {
  return Date.parse(`${lastDays(days, now)[0]}T00:00:00+08:00`);
}

/* -------------------------------------------------------------- payments */

export type PaymentKind = "paid" | "free" | "admin";

/**
 * What a finished request brought in. Null while it's still open (or it ended
 * without an unlock). "free": approved with a reason and no payment. "admin":
 * unlocked by an admin while making the card, so not a sale through the portal.
 */
export function outcome(r: TemplateRequest): { kind: PaymentKind; amount: number } | null {
  if (r.status !== "approved" && r.status !== "paid") return null;
  if (r.byAdmin) return { kind: "admin", amount: 0 };
  const amount = r.payment?.amountPaid ?? r.paidAmount ?? (r.status === "paid" ? r.price : 0);
  if (amount > 0) return { kind: "paid", amount };
  return { kind: "free", amount: 0 };
}

export function finishedAt(r: TemplateRequest): string | undefined {
  return r.approvedAt ?? r.resolvedAt ?? r.updatedAt;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export type PaymentStats = {
  collected: number;
  sales: number;
  free: number;
  byAdmin: number;
  daily: { day: string; amount: number; count: number }[];
  awaitingReview: { count: number; amount: number; oldest: string | null };
  awaitingPayment: { count: number; amount: number };
  /** Requests made in the range, and how far they got. */
  funnel: { requested: number; submitted: number; unlocked: number; declined: number; cancelled: number };
  rejectedProofs: number;
  /** Hours from a client's payment proof to the unlock. */
  medianReviewHours: number | null;
  /** Approved for less than the price at the time. */
  underpaid: TemplateRequest[];
  byTemplate: { templateId: string; amount: number; count: number }[];
  recent: (TemplateRequest & { amount: number; kind: PaymentKind })[];
};

export function paymentStats(requests: TemplateRequest[], days: number, now = Date.now()): PaymentStats {
  const since = rangeStart(days, now);
  const daily = new Map(lastDays(days, now).map((d) => [d, { day: d, amount: 0, count: 0 }]));
  const byTemplate = new Map<string, { templateId: string; amount: number; count: number }>();
  const reviewHours: number[] = [];
  const s: PaymentStats = {
    collected: 0,
    sales: 0,
    free: 0,
    byAdmin: 0,
    daily: [],
    awaitingReview: { count: 0, amount: 0, oldest: null },
    awaitingPayment: { count: 0, amount: 0 },
    funnel: { requested: 0, submitted: 0, unlocked: 0, declined: 0, cancelled: 0 },
    rejectedProofs: 0,
    medianReviewHours: null,
    underpaid: [],
    byTemplate: [],
    recent: [],
  };

  for (const r of requests) {
    // Open items are shown whatever the range: they need action now.
    if (r.status === "payment_submitted") {
      s.awaitingReview.count++;
      s.awaitingReview.amount += r.payment?.amountPaid ?? r.price;
      const at = r.payment?.submittedAt ?? r.updatedAt ?? r.requestedAt;
      if (!s.awaitingReview.oldest || at < s.awaitingReview.oldest) s.awaitingReview.oldest = at;
    }
    if (r.status === "pending_payment" || r.status === "awaiting_payment" || r.status === "payment_rejected" || r.status === "pending") {
      s.awaitingPayment.count++;
      s.awaitingPayment.amount += r.price;
    }

    if (inRange(r.requestedAt, since) && !r.byAdmin) {
      s.funnel.requested++;
      if (r.payment || r.paidAmount || r.status === "paid" || r.status === "approved") s.funnel.submitted++;
      if (r.status === "approved" || r.status === "paid") s.funnel.unlocked++;
      if (r.status === "declined") s.funnel.declined++;
      if (r.status === "cancelled") s.funnel.cancelled++;
      if (r.status === "payment_rejected" || (r.payment?.attempt ?? 1) > 1) s.rejectedProofs++;
    }

    const o = outcome(r);
    const done = finishedAt(r);
    if (!o || !inRange(done, since)) continue;
    if (o.kind === "admin") s.byAdmin++;
    if (o.kind === "free") s.free++;
    if (o.kind === "paid") {
      s.collected += o.amount;
      s.sales++;
      const d = daily.get(dayKey(Date.parse(done!)));
      if (d) {
        d.amount += o.amount;
        d.count++;
      }
      const t = byTemplate.get(r.templateId) ?? { templateId: r.templateId, amount: 0, count: 0 };
      t.amount += o.amount;
      t.count++;
      byTemplate.set(r.templateId, t);
      if (o.amount < r.price) s.underpaid.push(r);
      if (r.payment?.submittedAt && r.approvedAt) {
        const h = (Date.parse(r.approvedAt) - Date.parse(r.payment.submittedAt)) / 3_600_000;
        if (Number.isFinite(h) && h >= 0) reviewHours.push(h);
      }
    }
    if (o.kind !== "admin") s.recent.push({ ...r, amount: o.amount, kind: o.kind });
  }

  s.daily = [...daily.values()];
  s.byTemplate = [...byTemplate.values()].sort((a, b) => b.amount - a.amount);
  s.medianReviewHours = median(reviewHours);
  s.recent.sort((a, b) => (finishedAt(b) ?? "").localeCompare(finishedAt(a) ?? ""));
  s.recent = s.recent.slice(0, 10);
  return s;
}

/* ------------------------------------------------------- clients & cards */

export type PeopleStats = {
  cards: { total: number; published: number; drafts: number; unpublishedChanges: number; inReview: number; missingSnapshot: string[]; newInRange: number };
  clients: { total: number; active: number; invited: number; disabled: number; activeInRange: number; quiet: number };
  invites: { sentInRange: number; opened: number; accepted: number; open: number; expiringSoon: number; expired: number };
  templates: { templateId: string; count: number }[];
};

export function peopleStats(db: MockDB, days: number, opts: { checkSnapshots: boolean }, now = Date.now()): PeopleStats {
  const since = rangeStart(days, now);
  const cards = db.cards;
  const templates = new Map<string, number>();
  for (const c of cards) templates.set(c.templateId, (templates.get(c.templateId) ?? 0) + 1);

  const sent = db.invites.filter((i) => inRange(i.sentAt, since));
  const openInvites = db.invites.filter((i) => (i.status === "sent" || i.status === "opened") && Date.parse(i.expiresAt) > now);

  return {
    cards: {
      total: cards.length,
      published: cards.filter((c) => c.status === "published").length,
      drafts: cards.filter((c) => c.status === "draft").length,
      unpublishedChanges: cards.filter((c) => c.status === "published" && hasUnpublishedChanges(c)).length,
      inReview: cards.filter((c) => c.review?.status === "pending").length,
      // A live card whose public copy is missing shows "not available" to visitors.
      missingSnapshot: opts.checkSnapshots ? cards.filter((c) => c.status === "published" && !db.snapshots[c.id]).map((c) => c.id) : [],
      newInRange: cards.filter((c) => inRange(c.created_at, since)).length,
    },
    clients: {
      total: db.clients.length,
      active: db.clients.filter((c) => c.status === "active").length,
      invited: db.clients.filter((c) => c.status === "invited").length,
      disabled: db.clients.filter((c) => c.status === "disabled").length,
      activeInRange: db.clients.filter((c) => inRange(c.lastActiveAt, since)).length,
      // Active clients who haven't opened the portal in 30 days.
      quiet: db.clients.filter((c) => c.status === "active" && !inRange(c.lastActiveAt, now - 30 * DAY_MS)).length,
    },
    invites: {
      sentInRange: sent.length,
      opened: sent.filter((i) => i.openedAt || i.status === "opened" || i.status === "accepted").length,
      accepted: sent.filter((i) => i.status === "accepted").length,
      open: openInvites.length,
      expiringSoon: openInvites.filter((i) => Date.parse(i.expiresAt) - now < 2 * DAY_MS).length,
      expired: db.invites.filter((i) => i.status === "expired" || ((i.status === "sent" || i.status === "opened") && Date.parse(i.expiresAt) <= now)).length,
    },
    templates: [...templates.entries()].map(([templateId, count]) => ({ templateId, count })).sort((a, b) => b.count - a.count),
  };
}
