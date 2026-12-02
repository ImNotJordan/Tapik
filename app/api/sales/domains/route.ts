/** Sender details → "Check my Resend domains". Admins only. */
import { NextResponse, type NextRequest } from "next/server";
import { EmailError, listDomains } from "@/lib/sales/email";
import { fail, guard, ready } from "@/lib/sales/server";

export async function GET(req: NextRequest) {
  const admin = await guard(req, { mutate: false });
  if (admin instanceof NextResponse) return admin;
  if (!ready().email) return fail(503, "Email sending isn’t set up. Add RESEND_API_KEY on Vercel.");
  try {
    return NextResponse.json({ domains: await listDomains() });
  } catch (e) {
    return fail(502, e instanceof EmailError ? e.message : "Couldn’t reach Resend.");
  }
}
