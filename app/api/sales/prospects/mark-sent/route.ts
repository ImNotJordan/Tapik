/** After a mail-merge export: mark those prospects as sent. Skips anyone marked Do not contact. Admins only. */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, guard, readJson } from "@/lib/sales/server";
import { markSent } from "@/lib/sales/store";

const body = z.object({ ids: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).min(1).max(500) });

export async function POST(req: NextRequest) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Nothing to mark.");
  return NextResponse.json({ prospects: await markSent(parsed.data.ids, admin.uid) });
}
