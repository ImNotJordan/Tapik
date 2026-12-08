/**
 * Approve and send: emails exactly the subject and body the admin approved, to
 * that prospect only, from the sender address. Admins only.
 *
 * The store refuses Do not contact, anyone already contacted, and missing
 * addresses, and claims the send so two tabs can't email the same person.
 * Resend's idempotency key (prospect + exact text) covers retries.
 */
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { BRAND } from "@/lib/brand";
import { EmailError, sendEmail } from "@/lib/sales/email";
import { fail, guard, readJson, ready } from "@/lib/sales/server";
import { fixLinks, validEmail } from "@/lib/sales/shared";
import { claimSend, completeSend, getSender, releaseSend } from "@/lib/sales/store";

export const maxDuration = 30;

const body = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  subject: z.string().trim().min(1).max(140),
  body: z.string().trim().min(1).max(8000),
});

const cleanName = (n: string) => n.replace(/["<>\r\n]/g, "").trim();

export async function POST(req: NextRequest) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  if (!ready().email) return fail(503, "Email sending isn’t set up. Add RESEND_API_KEY on Vercel.");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Add a subject and an email first.");
  // Never send the old Vercel address; the saved copy shows what actually went out.
  const id = parsed.data.id;
  const subject = fixLinks(parsed.data.subject);
  const text = fixLinks(parsed.data.body);

  const sender = await getSender();
  if (!validEmail(sender.fromEmail)) return fail(409, "Add your sending address in Sender details first.");

  const claim = await claimSend(id);
  if ("error" in claim) return fail(...claim.error);
  const p = claim.prospect;

  const name = cleanName(sender.name);
  const idempotencyKey = `tapik-${p.id}-${createHash("sha256").update(`${subject}\n${text}`).digest("hex").slice(0, 32)}`;
  try {
    const { id: resendId } = await sendEmail({
      from: name ? `${name} <${sender.fromEmail}>` : sender.fromEmail,
      to: p.email,
      subject,
      text,
      // "Replies go to" in the sender details, else the business inbox (never the sending domain).
      replyTo: validEmail(sender.replyTo) ? sender.replyTo : BRAND.supportEmail,
      idempotencyKey,
    });
    const prospect = await completeSend(p.id, { subject, body: text, resendId, sentFrom: sender.fromEmail }, admin.uid);
    return NextResponse.json({ prospect });
  } catch (e) {
    // When Resend may have sent it, the claim stays (it expires on its own) so a quick retry can't double-send.
    if (!(e instanceof EmailError && e.unsure)) await releaseSend(p.id);
    console.error("[sales] send failed", p.id, e instanceof Error ? e.message : e);
    return fail(502, e instanceof EmailError ? e.message : "Couldn’t send. Try again.");
  }
}
