/**
 * Write pitches for up to PITCH_BATCH prospects: one Claude request each, side by
 * side, saved as they finish. The screen sends batches one after another and
 * can stop between them. Nothing is emailed here. Admins only.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { aiMessage, writePitch } from "@/lib/sales/ai";
import { fail, guard, readJson, ready } from "@/lib/sales/server";
import { PITCH_BATCH } from "@/lib/sales/shared";
import { getProspects, getSender, savePitch } from "@/lib/sales/store";

export const maxDuration = 60;

const body = z.object({ ids: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).min(1).max(PITCH_BATCH) });

export async function POST(req: NextRequest) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  if (!ready().ai) return fail(503, "Claude isn’t set up on the server. Add ANTHROPIC_API_KEY on Vercel.");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, `Pick 1 to ${PITCH_BATCH} prospects.`);

  const sender = await getSender();
  if (!sender.name) return fail(409, "Add your sender details first, so the pitches are signed.");
  const targets = (await getProspects(parsed.data.ids)).filter((p) => p.status !== "no");

  const results = await Promise.allSettled(targets.map(async (p) => savePitch(p, await writePitch(p, sender), admin.uid)));
  const written = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const errors = results.flatMap((r, i) => {
    if (r.status === "fulfilled") return [];
    console.error("[sales] pitch failed", targets[i].id, r.reason instanceof Error ? r.reason.message : r.reason);
    return [{ id: targets[i].id, error: aiMessage(r.reason) }];
  });
  return NextResponse.json({ written, errors });
}
