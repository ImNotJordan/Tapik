/**
 * Add prospects: the businesses picked in "Add prospects", or rows from an
 * import file (which may carry a drafted pitch and a stage). Duplicates by
 * email are skipped, here and against the saved list. Admins only.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, guard, readJson } from "@/lib/sales/server";
import { importRow, senderInput } from "@/lib/sales/shared";
import { addProspects, saveSender } from "@/lib/sales/store";

const body = z.object({
  prospects: z.array(z.unknown()).min(1).max(500),
  /** Import only: sender details saved with the old list. Used when none are saved yet. */
  sender: z.unknown().optional(),
});

export async function POST(req: NextRequest) {
  const admin = await guard(req, { mutate: true });
  if (admin instanceof NextResponse) return admin;
  const parsed = body.safeParse(await readJson(req, 2_000_000));
  if (!parsed.success) return fail(400, "Nothing to add (500 at most per import).");

  const rows = parsed.data.prospects.flatMap((r) => {
    const row = importRow.safeParse(r);
    return row.success ? [row.data] : [];
  });
  const { created, skippedDuplicate } = await addProspects(rows, admin.uid);

  if (parsed.data.sender) {
    const s = senderInput.safeParse(parsed.data.sender);
    if (s.success) await saveSender(s.data, admin.uid, { onlyIfMissing: true });
  }
  return NextResponse.json({ created, skippedDuplicate, skippedInvalid: parsed.data.prospects.length - rows.length });
}
