/** "Add prospects": Claude reads pasted listings and returns the businesses in them. Nothing is saved here. Admins only. */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { aiMessage, extractBusinesses } from "@/lib/sales/ai";
import { fail, guard, readJson, ready } from "@/lib/sales/server";
import { prospectInput } from "@/lib/sales/shared";

export const maxDuration = 60;

const body = z.object({ text: z.string().trim().min(1).max(20_000) });

export async function POST(req: NextRequest) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  if (!ready().ai) return fail(503, "Claude isn’t set up on the server. Add ANTHROPIC_API_KEY on Vercel.");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Paste up to 20,000 characters of text.");
  try {
    const found = await extractBusinesses(parsed.data.text);
    // The same cleaning as saving: invalid emails and non-https sources become "".
    const businesses = found.flatMap((b) => {
      const r = prospectInput.safeParse(b);
      return r.success ? [r.data] : [];
    });
    return NextResponse.json({ businesses });
  } catch (e) {
    console.error("[sales] extract failed", e instanceof Error ? e.message : e);
    return fail(502, aiMessage(e));
  }
}
