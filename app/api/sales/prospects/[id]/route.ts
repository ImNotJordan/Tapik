/** Edit one prospect's subject, email or notes, or move its stage (rules in lib/sales/store.ts). Admins only. */
import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, readJson } from "@/lib/sales/server";
import { prospectPatch } from "@/lib/sales/shared";
import { patchProspect } from "@/lib/sales/store";

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/sales/prospects/[id]">) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  const { id } = await ctx.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return fail(400, "That prospect is missing.");
  const parsed = prospectPatch.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "That didn’t save.");
  const res = await patchProspect(id, parsed.data, admin.uid);
  if ("error" in res) return fail(...res.error);
  return NextResponse.json(res);
}
