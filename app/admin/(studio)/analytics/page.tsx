import type { Metadata } from "next";
import { Analytics } from "@/components/admin/analytics/analytics";
import { StudioShell } from "@/components/admin/studio-shell";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <StudioShell>
      <Analytics />
    </StudioShell>
  );
}
