import { seedBundle } from "@/lib/mock";
import { withLook } from "../preview-kit";
import { manifest } from "./manifest";

/** Joel Mercado, the freight card on the public landing. */
export const preview = withLook(seedBundle("card_joel"), { templateId: manifest.id });
