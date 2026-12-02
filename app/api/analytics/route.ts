/**
 * The Analytics report for Tapik Studio: speed, errors and system checks.
 * Admins only. Business numbers (payments, clients, cards) are computed in the
 * studio from data it already has, so they are not repeated here.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isFirebaseMode } from "@/lib/services/mode";
import { getServerSession } from "@/lib/services/session.server";
import { RANGES, type AnalyticsReport } from "@/lib/telemetry";

export async function GET(req: NextRequest) {
  const t = performance.now();
  const session = await getServerSession();
  const authMs = Math.round(performance.now() - t);
  if (!session || session.role !== "admin") return NextResponse.json({ error: "Sign in to Tapik Studio." }, { status: 401 });

  const asked = Number(req.nextUrl.searchParams.get("days"));
  const days = (RANGES as readonly number[]).includes(asked) ? asked : 7;
  if (!isFirebaseMode) return NextResponse.json({ mode: "mock", days } satisfies AnalyticsReport);

  try {
    const { buildReport } = await import("@/lib/telemetry-server");
    return NextResponse.json(await buildReport(days, authMs), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[analytics] report failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Analytics didn't load. The database may be unreachable." }, { status: 503 });
  }
}
