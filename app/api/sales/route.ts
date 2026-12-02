/** Sales overview: every prospect, the sender details, and which services are set up. Admins only. */
import { NextResponse, type NextRequest } from "next/server";
import { guard, ready } from "@/lib/sales/server";
import { getSender, listProspects } from "@/lib/sales/store";
import type { SalesOverview } from "@/lib/sales/shared";

export async function GET(req: NextRequest) {
  const admin = await guard(req, { mutate: false });
  if (admin instanceof NextResponse) return admin;
  const [prospects, sender] = await Promise.all([listProspects(), getSender()]);
  return NextResponse.json({ prospects, sender, ready: ready() } satisfies SalesOverview, { headers: { "cache-control": "no-store" } });
}
