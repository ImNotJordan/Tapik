import "server-only";

/**
 * Server side of Sales: who may call it. Every /api/sales route is admins
 * only, and changes must come from the studio itself (same origin).
 * The data lives in lib/sales/store.ts.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isFirebaseMode } from "@/lib/services/mode";
import { getServerSession } from "@/lib/services/session.server";

export type Admin = { uid: string; email: string | null };

export function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.nextUrl.host;
  } catch {
    return false;
  }
}

/** The signed-in admin, or the response to send back instead. */
export async function guard(req: NextRequest, { mutate }: { mutate: boolean }): Promise<Admin | NextResponse> {
  if (!isFirebaseMode) return fail(503, "Sales works on the live site. This demo build has no shared database.");
  if (mutate && !sameOrigin(req)) return fail(403, "Cross-site request refused.");
  const s = await getServerSession();
  if (!s || s.role !== "admin") return fail(401, "Sign in to Tapik Studio.");
  return { uid: s.uid, email: s.email };
}

/** Which outside services the server can reach. The screen explains what's missing. */
export function ready() {
  return { ai: !!process.env.ANTHROPIC_API_KEY, email: !!process.env.RESEND_API_KEY };
}

export async function readJson<T>(req: NextRequest, max = 64_000): Promise<T | null> {
  try {
    const text = await req.text();
    if (text.length > max) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
