/**
 * "Add prospects → Search the web": Claude searches the web and opens business
 * pages (Anthropic's web search and web fetch tools), then lists what it found.
 * Nothing is saved here; the admin picks what to add. Admins only.
 *
 * Businesses already in the list are sent as a skip list (names only) and
 * flagged if they come back anyway. Each result says whether its source page
 * and its email were really among what the search returned.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { searchBusinesses, searchMessage } from "@/lib/sales/ai";
import { fail, guard, readJson, ready } from "@/lib/sales/server";
import { SEARCH_COUNTS, nameKey, prospectInput, type SearchHit } from "@/lib/sales/shared";
import { knownBusinesses } from "@/lib/sales/store";

/** A search with several page fetches takes one to two minutes. */
export const maxDuration = 180;

const body = z.object({
  query: z.string().trim().min(3).max(200),
  count: z.literal(SEARCH_COUNTS).catch(SEARCH_COUNTS[0]),
});

export async function POST(req: NextRequest) {
  const started = Date.now();
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  if (!ready().ai) return fail(503, "Claude isn’t set up on the server. Add ANTHROPIC_API_KEY on Vercel.");
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, "Describe what to look for, for example “dental clinics in Zamboanga City”.");
  const { query, count } = parsed.data;

  try {
    const known = await knownBusinesses();
    // Finish 15 s before the function limit so the answer always gets back.
    const out = await searchBusinesses(query, count, known.names.slice(0, 300), started + (maxDuration - 15) * 1000);
    const knownNames = new Set(known.names.map(nameKey));
    const here = new Set<string>();
    const businesses: SearchHit[] = out.businesses.flatMap((b) => {
      // The same cleaning as saving: invalid emails and non-https sources become "".
      const r = prospectInput.safeParse(b);
      if (!r.success) return [];
      const p = r.data;
      const key = nameKey(p.name);
      // The same business twice in one answer.
      if (here.has(key) || (p.email && here.has(p.email))) return [];
      here.add(key);
      if (p.email) here.add(p.email);
      return [{ ...p, dup: knownNames.has(key) || (!!p.email && known.emails.has(p.email)), sourceSeen: !!p.source && b.sourceSeen, emailSeen: !!p.email && b.emailSeen }];
    });
    return NextResponse.json({ businesses, searches: out.searches, pages: out.pages });
  } catch (e) {
    console.error("[sales] web search failed", e instanceof Error ? e.message : e);
    return fail(502, searchMessage(e));
  }
}
