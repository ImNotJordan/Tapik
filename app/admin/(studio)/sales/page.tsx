import type { Metadata } from "next";
import { Sales } from "@/components/admin/sales/sales";
import { StudioShell } from "@/components/admin/studio-shell";

export const metadata: Metadata = { title: "Sales" };

export default function SalesPage() {
  return (
    <StudioShell>
      <Sales />
    </StudioShell>
  );
}
