import type { Metadata } from "next";
import { Inquiries } from "@/components/admin/inquiries";
import { StudioShell } from "@/components/admin/studio-shell";

export const metadata: Metadata = { title: "Messages" };

export default function InquiriesPage() {
  return (
    <StudioShell>
      <Inquiries />
    </StudioShell>
  );
}
