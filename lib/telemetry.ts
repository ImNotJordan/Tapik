/**
 * Speed and error telemetry: the shared rules. Plain TypeScript with no Firebase
 * imports, so the browser reporter, the API routes and the Analytics screen agree
 * on names, buckets and thresholds.
 *
 * What is collected (and what is not):
 * - One beacon per page load: Web Vitals, the page area, the card (public cards
 *   only), a coarse device class and the network type the browser reports.
 * - Browser errors: message (redacted), file name, page area and path (tokens removed).
 * - No cookies, no IP addresses, no user agents, no visitor IDs. Counts are
 *   stored per day, so nothing identifies a visitor.
 */

/** Where a page belongs. "server" is only used for errors from the Next.js server. */
export const AREAS = ["card", "portal", "studio", "site", "server"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABEL: Record<Area, string> = {
  card: "Public cards",
  portal: "Client portal",
  studio: "Tapik Studio",
  site: "Landing page",
  server: "Server",
};

export const METRICS = ["LCP", "FCP", "TTFB", "INP", "CLS"] as const;
export type MetricName = (typeof METRICS)[number];

export const METRIC_INFO: Record<MetricName, { label: string; plain: string; unit: "ms" | "score" }> = {
  LCP: { label: "Card visible", plain: "Time until the main content (photo, name) is on screen. The number visitors feel most.", unit: "ms" },
  FCP: { label: "First paint", plain: "Time until anything at all appears after the tap.", unit: "ms" },
  TTFB: { label: "Server response", plain: "Time until the server starts answering. Slow here means hosting or network, not the card design.", unit: "ms" },
  INP: { label: "Tap response", plain: "How long the page takes to react when someone taps a button (Call, Save contact).", unit: "ms" },
  CLS: { label: "Layout shift", plain: "How much the page jumps while loading. 0 is perfectly still.", unit: "score" },
};

/** Google's Core Web Vitals thresholds: [good up to, needs improvement up to]; above is poor. */
export const THRESHOLDS: Record<MetricName, [number, number]> = {
  LCP: [2500, 4000],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
  INP: [200, 500],
  CLS: [0.1, 0.25],
};

export type Rating = "good" | "ni" | "poor";

export function rate(metric: MetricName, value: number): Rating {
  const [good, ni] = THRESHOLDS[metric];
  return value <= good ? "good" : value <= ni ? "ni" : "poor";
}

/**
 * Histogram bucket upper bounds. Bucket i holds values <= BOUNDS[i]; the last
 * bucket (index BOUNDS.length) holds everything above. Percentiles are read
 * from these, so they are estimates to within one bucket.
 */
const MS_BOUNDS = [100, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 1800, 2100, 2500, 3000, 3500, 4000, 5000, 6000, 8000, 10000, 15000];
const CLS_BOUNDS = [0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.35, 0.5, 0.75, 1];
export const BOUNDS: Record<MetricName, number[]> = { LCP: MS_BOUNDS, FCP: MS_BOUNDS, TTFB: MS_BOUNDS, INP: MS_BOUNDS, CLS: CLS_BOUNDS };

export function bucketOf(metric: MetricName, value: number): number {
  const b = BOUNDS[metric];
  const i = b.findIndex((bound) => value <= bound);
  return i === -1 ? b.length : i;
}

/** Highest plausible value per metric; anything above is a broken measurement and is dropped. */
export const MAX_VALUE: Record<MetricName, number> = { LCP: 120_000, FCP: 120_000, TTFB: 120_000, INP: 60_000, CLS: 50 };

/** Per-metric totals as stored in a daily document. */
export type MetricAgg = { n: number; sum: number; h: Record<string, number>; good: number; ni: number; poor: number };

export function emptyAgg(): MetricAgg {
  return { n: 0, sum: 0, h: {}, good: 0, ni: 0, poor: 0 };
}

export function mergeAgg(into: MetricAgg, add: Partial<MetricAgg> | undefined): MetricAgg {
  if (!add) return into;
  into.n += add.n ?? 0;
  into.sum += add.sum ?? 0;
  into.good += add.good ?? 0;
  into.ni += add.ni ?? 0;
  into.poor += add.poor ?? 0;
  for (const [k, v] of Object.entries(add.h ?? {})) into.h[k] = (into.h[k] ?? 0) + (v ?? 0);
  return into;
}

/**
 * Percentile from a histogram, interpolated inside the bucket it falls in.
 * Returns null without data. The open top bucket reports its lower bound.
 */
export function percentile(metric: MetricName, agg: MetricAgg, p = 0.75): number | null {
  const bounds = BOUNDS[metric];
  const counts = Array.from({ length: bounds.length + 1 }, (_, i) => agg.h[String(i)] ?? 0);
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const target = total * p;
  let seen = 0;
  for (let i = 0; i < counts.length; i++) {
    const c = counts[i];
    if (c === 0) continue;
    if (seen + c >= target) {
      const lo = i === 0 ? 0 : bounds[i - 1];
      if (i === bounds.length) return lo;
      const hi = bounds[i];
      return lo + ((target - seen) / c) * (hi - lo);
    }
    seen += c;
  }
  return bounds[bounds.length - 1];
}

export function formatMetric(metric: MetricName, value: number | null): string {
  if (value === null) return "No data";
  if (METRIC_INFO[metric].unit === "score") return value < 0.01 ? "0" : value.toFixed(2);
  return value < 1000 ? `${Math.round(value / 10) * 10} ms` : `${(value / 1000).toFixed(1)} s`;
}

export const DEVICES = ["mobile", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];

/** navigator.connection.effectiveType, where the browser reports it (Chrome and Android do; Safari doesn't). */
export const NETS = ["4g", "3g", "2g", "slow-2g", "unknown"] as const;
export type Net = (typeof NETS)[number];

/* ------------------------------------------------------------------ days */

/** Days are counted in Philippine time (UTC+8, no daylight saving), where Tapik's clients are. */
const PH_OFFSET_MS = 8 * 60 * 60 * 1000;

/** "2026-12-02" for a timestamp, in Philippine time. */
export function dayKey(ms = Date.now()): string {
  return new Date(ms + PH_OFFSET_MS).toISOString().slice(0, 10);
}

/** The last `days` day keys, oldest first, ending today (Philippine time). */
export function lastDays(days: number, now = Date.now()): string[] {
  return Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * 86_400_000));
}

/** Telemetry documents are kept this long (Firestore TTL on `expireAt`, if the policy is turned on). */
export const RETENTION_DAYS = 400;

/* ------------------------------------------------------------ redaction */

/**
 * Paths without secrets: invite tokens and sign-in codes never leave the browser.
 * Query strings and hashes are dropped (sign-in links carry one-time codes there).
 */
export function cleanPath(path: string): string {
  const p = path.split(/[?#]/)[0].slice(0, 200) || "/";
  return p.replace(/^\/invite\/[^/]+/, "/invite/[token]");
}

/** Error text without addresses, query strings or long tokens. */
export function cleanMessage(message: string): string {
  return message
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
    .replace(/\?[^\s"')]+/g, "?[query]")
    .replace(/\/invite\/[A-Za-z0-9_-]+/g, "/invite/[token]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[token]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Which area a path belongs to. Null: not tracked (the style guide and template previews are internal tools). */
export function areaOf(path: string): Exclude<Area, "server"> | null {
  if (path.startsWith("/c/")) return "card";
  if (path.startsWith("/portal") || path.startsWith("/invite")) return "portal";
  if (path.startsWith("/admin")) return "studio";
  if (path.startsWith("/design") || path.startsWith("/api")) return null;
  return "site";
}

/* --------------------------------------------------------------- beacons */

export type VitalsBeacon = {
  kind: "vitals";
  path: string;
  /** Public cards only: the slug in the URL. The server looks up the card. */
  slug?: string;
  metrics: Partial<Record<MetricName, number>>;
  device: Device;
  net: Net;
};

export type ErrorBeacon = {
  kind: "error";
  path: string;
  slug?: string;
  message: string;
  /** Script file name only (no host or query). */
  source?: string;
  /** "runtime" (uncaught), "promise" (unhandled rejection), "sync" (a save Firestore refused). */
  type: "runtime" | "promise" | "sync";
};

export type Beacon = VitalsBeacon | ErrorBeacon;

/** Shape of an analytics API answer, shared by the route and the screen. */
export type AreaSpeed = {
  views: number;
  errors: number;
  metrics: Record<MetricName, MetricAgg>;
  devices: Record<string, number>;
  nets: Record<string, number>;
};

export type DaySpeed = { day: string; views: number; errors: number; lcp: MetricAgg };

export type CardSpeed = { cardId: string; slug: string; views: number; errors: number; lcp: MetricAgg; inp: MetricAgg };

export type ErrorGroup = { id: string; area: Area; message: string; source: string; path: string; type: string; count: number; lastSeen: string };

export type Probe = { ok: boolean; ms: number | null; detail: string };

export type MailHealth = {
  total: number;
  sent: number;
  failed: number;
  /** Claimed by the sendMail function more than 10 minutes ago and never finished. */
  stuck: number;
  /** Never picked up by the function, older than 10 minutes. */
  unclaimed: number;
  lastSentAt: string | null;
  lastError: { message: string; at: string | null } | null;
};

export type AnalyticsReport =
  | { mode: "mock"; days: number }
  | {
      mode: "firebase";
      days: number;
      generatedAt: string;
      areas: Record<Area, AreaSpeed>;
      daily: Record<Area, DaySpeed[]>;
      cards: CardSpeed[];
      errorGroups: ErrorGroup[];
      probes: { firestore: Probe; auth: Probe; mail: Probe };
      mail: MailHealth;
      inquiries: { inRange: number; unseen: number };
    };

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
