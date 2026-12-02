/**
 * Speed and error beacons from browsers (components/telemetry/telemetry-reporter.tsx).
 * Public, so it trusts nothing: same-origin only, small bodies, strict shapes,
 * a per-address limit, and public-card beacons must name a card that exists.
 * Always answers 204 quickly; the write happens after the response.
 */
import { after, type NextRequest } from "next/server";
import { z } from "zod";
import { isFirebaseMode } from "@/lib/services/mode";
import { areaOf, DEVICES, MAX_VALUE, METRICS, NETS, type Area, type Beacon } from "@/lib/telemetry";

const MAX_BODY = 4096;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 60;
const hits = new Map<string, number[]>();

const path = z.string().min(1).max(200).startsWith("/");
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/).optional();
const metricValues = z
  .object(Object.fromEntries(METRICS.map((m) => [m, z.number().finite().min(0).max(MAX_VALUE[m]).optional()])) as Record<(typeof METRICS)[number], z.ZodOptional<z.ZodNumber>>)
  .strict();

const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("vitals"), path, slug, metrics: metricValues, device: z.enum(DEVICES), net: z.enum(NETS) }).strict(),
  z
    .object({
      kind: z.literal("error"),
      path,
      slug,
      message: z.string().min(1).max(400),
      source: z.string().max(80).optional(),
      type: z.enum(["runtime", "promise", "sync"]),
    })
    .strict(),
]);

const noContent = () => new Response(null, { status: 204 });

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
  // Forget old addresses so the map can't grow without bound.
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_HITS;
}

export async function POST(req: NextRequest) {
  // Refusals are silent: a beacon has no one to show an error to.
  if (!isFirebaseMode || !sameOrigin(req)) return noContent();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return noContent();

  const text = await req.text();
  if (text.length > MAX_BODY) return noContent();
  let parsed: Beacon;
  try {
    const result = schema.safeParse(JSON.parse(text));
    if (!result.success) return noContent();
    parsed = result.data as Beacon;
  } catch {
    return noContent();
  }
  const beacon = parsed;
  const area = areaOf(beacon.path);
  if (!area) return noContent();

  after(async () => {
    try {
      let cardId: string | null = null;
      let cardSlug: string | null = null;
      if (area === "card") {
        // Only cards that exist count, so made-up links can't fill the database. Cached lookup.
        if (!beacon.slug) return;
        const { getCardBySlug } = await import("@/lib/services/public-cards");
        const bundle = await getCardBySlug(beacon.slug);
        if (!bundle) return;
        cardId = bundle.card.id;
        cardSlug = beacon.slug;
      }
      const { recordError, recordVitals } = await import("@/lib/telemetry-server");
      if (beacon.kind === "vitals") await recordVitals(area as Area, cardId, cardSlug, beacon);
      else await recordError({ area, cardId, slug: cardSlug, message: beacon.message, source: beacon.source, path: beacon.path, type: beacon.type });
    } catch (error) {
      console.error("[telemetry] save failed", error instanceof Error ? error.message : error);
    }
  });
  return noContent();
}
