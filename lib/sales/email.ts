import "server-only";

/**
 * Sales email through Resend's REST API (https://resend.com/docs/api-reference).
 * Separate from the app's own mail queue (functions/src/send-mail.ts): pitches
 * go out from the sales address on a Resend-verified domain, one at a time,
 * only after an admin approves them.
 *
 * Every send carries an Idempotency-Key built from the prospect and the exact
 * text, so a double click or a retry within 24 hours can't email twice.
 */
/** RESEND_API_BASE only for local tests against a stand-in server. */
const API = process.env.RESEND_API_BASE || "https://api.resend.com";

export class EmailError extends Error {
  /** True when Resend may have sent it anyway (timeout, 5xx): the admin should check Resend before retrying. */
  constructor(message: string, readonly unsure = false) {
    super(message);
  }
}

function key(): string {
  const k = process.env.RESEND_API_KEY;
  if (!k) throw new EmailError("Email sending isn’t set up. Add RESEND_API_KEY on Vercel.");
  return k;
}

async function call(path: string, init: RequestInit & { timeoutMs?: number }): Promise<Response> {
  try {
    return await fetch(`${API}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${key()}`, "content-type": "application/json", ...init.headers },
      signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
      cache: "no-store",
    });
  } catch (e) {
    if (e instanceof EmailError) throw e;
    throw new EmailError("Resend didn’t answer, so the email may or may not have gone out. Check Resend’s Emails list before trying again.", true);
  }
}

async function reason(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  return (body?.message ?? res.statusText ?? "unknown reason").slice(0, 300);
}

export async function sendEmail(input: {
  from: string;
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  idempotencyKey: string;
}): Promise<{ id: string }> {
  const headers: Record<string, string> = {};
  // Lets mail apps show an Unsubscribe link that writes to the reply address.
  if (input.replyTo) headers["List-Unsubscribe"] = `<mailto:${input.replyTo}?subject=unsubscribe>`;
  const res = await call("/emails", {
    method: "POST",
    headers: { "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({
      from: input.from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
      ...(input.replyTo ? { reply_to: [input.replyTo] } : {}),
      ...(Object.keys(headers).length ? { headers } : {}),
    }),
  });
  if (res.ok) {
    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return { id: String(body.id ?? "").slice(0, 80) };
  }
  if (res.status >= 500) throw new EmailError("Resend didn’t confirm, so the email may or may not have gone out. Check Resend’s Emails list before trying again.", true);
  if (res.status === 401 || res.status === 403) {
    const why = await reason(res);
    throw new EmailError(/domain|verif|from/i.test(why) ? `Resend refused the From address: ${why} Use an address on a domain you’ve verified in Resend.` : "The Resend API key on the server was refused. Check RESEND_API_KEY on Vercel.");
  }
  if (res.status === 429) throw new EmailError("Resend is rate limiting. Wait a minute, then try again.");
  const why = await reason(res);
  throw new EmailError(`Resend refused the email: ${why}${/domain|verif|from/i.test(why) ? " Check that the From address is on a domain you’ve verified in Resend." : ""}`);
}

export async function listDomains(): Promise<{ name: string; status: string }[]> {
  const res = await call("/domains", { method: "GET" });
  if (!res.ok) throw new EmailError(res.status === 401 || res.status === 403 ? "This Resend key can’t list domains (a sending-only key can’t). Sending still works if the From address is on a verified domain." : `Resend couldn’t list domains: ${await reason(res)}`);
  const body = (await res.json()) as { data?: { name?: string; status?: string }[] };
  return (body.data ?? []).map((d) => ({ name: String(d.name ?? "domain"), status: String(d.status ?? "unknown") }));
}
