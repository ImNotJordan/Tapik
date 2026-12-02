import { seedBundle } from "@/lib/mock";
import { withLook } from "../preview-kit";
import { manifest } from "./manifest";

/** Lia Soriano, the café card on the public landing. */
export const preview = withLook(seedBundle("card_lia"), { templateId: manifest.id });
