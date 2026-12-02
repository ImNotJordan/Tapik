/** Sender details: who signs the pitches and which address sends them. Admins only. */
import { NextResponse, type NextRequest } from "next/server";
import { fail, guard, readJson } from "@/lib/sales/server";
import { senderInput } from "@/lib/sales/shared";
import { saveSender } from "@/lib/sales/store";

export async function PUT(req: NextRequest) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  const parsed = senderInput.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Those details didn’t save.");
  await saveSender(parsed.data, admin.uid);
  return NextResponse.json({ sender: parsed.data });
}
