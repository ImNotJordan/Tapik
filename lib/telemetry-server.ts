import "server-only";

/**
 * Server side of telemetry: stores beacons as daily counters and builds the
 * Analytics report. Admin SDK only; Firestore rules give browsers no access
 * to these collections (no rule matches them, so they are denied).
 *
 * Cost: one Firestore write per page load (plus one per distinct error). The
 * report reads one document per area or card per day in the range.
 */
import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { COL, SETTINGS } from "@/lib/firebase/model";
import {
  AREAS,
  METRICS,
  RETENTION_DAYS,
  bucketOf,
  cleanMessage,
  cleanPath,
  dayKey,
  emptyAgg,
  lastDays,
  mergeAgg,
  rate,
  type AnalyticsReport,
  type Area,
  type AreaSpeed,
  type CardSpeed,
  type DaySpeed,
  type ErrorGroup,
  type MailHealth,
  type MetricAgg,
  type MetricName,
  type Probe,
  type VitalsBeacon,
} from "@/lib/telemetry";

const inc = FieldValue.increment;

function expireAt(): Date {
  return new Date(Date.now() + RETENTION_DAYS * 86_400_000);
}

function dailyRef(db: Firestore, day: string, area: Area, key: string) {
  return db.collection(COL.metricsDaily).doc(`${day}__${area}__${key}`);
}

/** One page load: views, device, network and each Web Vital into its histogram. */
export async function recordVitals(area: Area, cardId: string | null, slug: string | null, b: VitalsBeacon): Promise<void> {
  const db = adminDb();
  const day = dayKey();
  const vitals: Record<string, unknown> = {};
  for (const name of METRICS) {
    const v = b.metrics[name];
    if (typeof v !== "number") continue;
    vitals[name] = { n: inc(1), sum: inc(v), h: { [String(bucketOf(name, v))]: inc(1) }, [rate(name, v)]: inc(1) };
  }
  await dailyRef(db, day, area, cardId ?? "all").set(
    {
      day,
      area,
      key: cardId ?? "all",
      ...(slug ? { slug } : {}),
      views: inc(1),
      devices: { [b.device]: inc(1) },
      nets: { [b.net]: inc(1) },
      vitals,
      updatedAt: new Date(),
      expireAt: expireAt(),
    },
    { merge: true },
  );
}

/** One error: counted per area (and card), and grouped by message for the error list. */
export async function recordError(e: { area: Area; cardId?: string | null; slug?: string | null; message: string; source?: string; path: string; type: string }): Promise<void> {
  const db = adminDb();
  const day = dayKey();
  const message = cleanMessage(e.message);
  const source = (e.source ?? "").slice(0, 80);
  const hash = createHash("sha256").update(`${e.area}|${e.type}|${message}|${source}`).digest("hex").slice(0, 20);
  const batch = db.batch();
  batch.set(
    db.collection(COL.errorGroups).doc(`${day}__${hash}`),
    { day, hash, area: e.area, type: e.type, message, source, path: cleanPath(e.path), count: inc(1), lastSeen: new Date(), expireAt: expireAt() },
    { merge: true },
  );
  batch.set(
    dailyRef(db, day, e.area, e.cardId ?? "all"),
    { day, area: e.area, key: e.cardId ?? "all", ...(e.slug ? { slug: e.slug } : {}), errors: inc(1), updatedAt: new Date(), expireAt: expireAt() },
    { merge: true },
  );
  await batch.commit();
}

/* ---------------------------------------------------------------- report */

type DailyDoc = {
  day: string;
  area: Area;
  key: string;
  slug?: string;
  views?: number;
  errors?: number;
  devices?: Record<string, number>;
  nets?: Record<string, number>;
  vitals?: Partial<Record<MetricName, Partial<MetricAgg>>>;
};

function emptyArea(): AreaSpeed {
  return { views: 0, errors: 0, metrics: Object.fromEntries(METRICS.map((m) => [m, emptyAgg()])) as Record<MetricName, MetricAgg>, devices: {}, nets: {} };
}

function addCounts(into: Record<string, number>, add: Record<string, number> | undefined) {
  for (const [k, v] of Object.entries(add ?? {})) into[k] = (into[k] ?? 0) + (Number(v) || 0);
}

const toISO = (v: unknown): string | null => {
  const d = (v as { toDate?: () => Date } | undefined)?.toDate?.();
  return d ? d.toISOString() : null;
};

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T | null; ms: number; error: string | null }> {
  const t = performance.now();
  try {
    const value = await fn();
    return { value, ms: Math.round(performance.now() - t), error: null };
  } catch (e) {
    return { value: null, ms: Math.round(performance.now() - t), error: e instanceof Error ? e.message.slice(0, 200) : "Failed" };
  }
}

const STUCK_MS = 10 * 60 * 1000;

async function mailHealth(db: Firestore, since: Date): Promise<MailHealth> {
  // Only the delivery fields: addresses and bodies are never read here.
  const snap = await db.collection(COL.mail).where("createdAt", ">=", since).select("createdAt", "delivery").limit(2000).get();
  const now = Date.now();
  const out: MailHealth = { total: 0, sent: 0, failed: 0, stuck: 0, unclaimed: 0, lastSentAt: null, lastError: null };
  let lastErrorAt = 0;
  for (const doc of snap.docs) {
    const d = doc.data() as { createdAt?: unknown; delivery?: { state?: string; endTime?: unknown; startTime?: unknown; error?: string } };
    out.total++;
    const created = Date.parse(toISO(d.createdAt) ?? "") || now;
    const state = d.delivery?.state;
    if (state === "SUCCESS") {
      out.sent++;
      const end = toISO(d.delivery?.endTime);
      if (end && (!out.lastSentAt || end > out.lastSentAt)) out.lastSentAt = end;
    } else if (state === "ERROR") {
      out.failed++;
      const end = Date.parse(toISO(d.delivery?.endTime) ?? "") || created;
      if (end >= lastErrorAt) {
        lastErrorAt = end;
        out.lastError = { message: cleanMessage(d.delivery?.error ?? "Unknown error"), at: new Date(end).toISOString() };
      }
    } else if (state === "PROCESSING") {
      const start = Date.parse(toISO(d.delivery?.startTime) ?? "") || created;
      if (now - start > STUCK_MS) out.stuck++;
    } else if (!state && now - created > STUCK_MS) {
      out.unclaimed++;
    }
  }
  return out;
}

export async function buildReport(days: number, authMs: number): Promise<AnalyticsReport> {
  const db = adminDb();
  const dayList = lastDays(days);
  const sinceDay = dayList[0];
  const since = new Date(Date.parse(`${sinceDay}T00:00:00+08:00`));

  const [probe, metricsSnap, errorsSnap, mail, inquiriesInRange, unseen] = await Promise.all([
    timed(() => db.collection(COL.settings).doc(SETTINGS.app).get()),
    db.collection(COL.metricsDaily).where("day", ">=", sinceDay).limit(10_000).get(),
    db.collection(COL.errorGroups).where("day", ">=", sinceDay).limit(2000).get(),
    timed(() => mailHealth(db, since)),
    db.collection(COL.inquiries).where("createdAt", ">=", since).count().get().then((s) => s.data().count).catch(() => 0),
    db.collection(COL.inquiries).where("seen", "==", false).count().get().then((s) => s.data().count).catch(() => 0),
  ]);

  const areas = Object.fromEntries(AREAS.map((a) => [a, emptyArea()])) as Record<Area, AreaSpeed>;
  const dailyMap = Object.fromEntries(AREAS.map((a) => [a, new Map(dayList.map((d) => [d, { day: d, views: 0, errors: 0, lcp: emptyAgg() } as DaySpeed]))])) as Record<Area, Map<string, DaySpeed>>;
  const cards = new Map<string, CardSpeed>();

  for (const doc of metricsSnap.docs) {
    const d = doc.data() as DailyDoc;
    if (!AREAS.includes(d.area)) continue;
    const a = areas[d.area];
    a.views += d.views ?? 0;
    a.errors += d.errors ?? 0;
    addCounts(a.devices, d.devices);
    addCounts(a.nets, d.nets);
    for (const m of METRICS) mergeAgg(a.metrics[m], d.vitals?.[m]);
    const day = dailyMap[d.area].get(d.day);
    if (day) {
      day.views += d.views ?? 0;
      day.errors += d.errors ?? 0;
      mergeAgg(day.lcp, d.vitals?.LCP);
    }
    if (d.area === "card" && d.key !== "all") {
      const c = cards.get(d.key) ?? { cardId: d.key, slug: d.slug ?? "", views: 0, errors: 0, lcp: emptyAgg(), inp: emptyAgg() };
      if (d.slug) c.slug = d.slug;
      c.views += d.views ?? 0;
      c.errors += d.errors ?? 0;
      mergeAgg(c.lcp, d.vitals?.LCP);
      mergeAgg(c.inp, d.vitals?.INP);
      cards.set(d.key, c);
    }
  }

  // The same error on different days is one row, with the counts added up.
  const groups = new Map<string, ErrorGroup>();
  for (const doc of errorsSnap.docs) {
    const d = doc.data() as { hash: string; area: Area; message: string; source?: string; path?: string; type?: string; count?: number; lastSeen?: unknown };
    const lastSeen = toISO(d.lastSeen) ?? "";
    const g = groups.get(d.hash);
    if (g) {
      g.count += d.count ?? 0;
      if (lastSeen > g.lastSeen) Object.assign(g, { lastSeen, path: d.path ?? g.path });
    } else {
      groups.set(d.hash, { id: d.hash, area: d.area, message: d.message, source: d.source ?? "", path: d.path ?? "", type: d.type ?? "runtime", count: d.count ?? 0, lastSeen });
    }
  }

  const mailValue = mail.value ?? { total: 0, sent: 0, failed: 0, stuck: 0, unclaimed: 0, lastSentAt: null, lastError: null };
  const mailProbe: Probe = mail.error
    ? { ok: false, ms: mail.ms, detail: "The email queue couldn't be read." }
    : mailValue.unclaimed > 0 || mailValue.stuck > 0
      ? { ok: false, ms: null, detail: `${mailValue.unclaimed + mailValue.stuck} email${mailValue.unclaimed + mailValue.stuck === 1 ? "" : "s"} waiting more than 10 minutes.` }
      : mailValue.failed > 0 && mailValue.sent === 0
        ? { ok: false, ms: null, detail: "Every email in this period failed." }
        : {
            ok: true,
            ms: null,
            detail: !mailValue.total
              ? "No emails in this period."
              : mailValue.sent + mailValue.failed < mailValue.total
                ? `${mailValue.sent} of ${mailValue.total} sent; the rest were queued in the last 10 minutes.`
                : `${mailValue.sent} of ${mailValue.total} sent.`,
          };

  return {
    mode: "firebase",
    days,
    generatedAt: new Date().toISOString(),
    areas,
    daily: Object.fromEntries(AREAS.map((a) => [a, [...dailyMap[a].values()]])) as Record<Area, DaySpeed[]>,
    cards: [...cards.values()].sort((a, b) => b.views - a.views),
    errorGroups: [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 25),
    probes: {
      firestore: probe.error ? { ok: false, ms: probe.ms, detail: "Database read failed." } : { ok: true, ms: probe.ms, detail: "Database read" },
      auth: { ok: true, ms: authMs, detail: "Session check" },
      mail: mailProbe,
    },
    mail: mailValue,
    inquiries: { inRange: inquiriesInRange, unseen },
  };
}
