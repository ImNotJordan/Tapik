import Image from "next/image";
import Link from "next/link";
import { posterSrc } from "@/lib/gallery";
import type { TemplateManifest } from "@/templates/types";

/**
 * One template in the gallery grid: its poster, name and who it suits. Links to the template's page.
 * `eager`: the tile is in the first row, where the largest picture on first load sits.
 * `blurb`: replaces "who it suits", e.g. why it fits the audience page it sits on.
 */
export function TemplateTile({ t, eager = false, blurb }: { t: TemplateManifest; eager?: boolean; blurb?: string }) {
  return (
    <Link href={`/templates/${t.id}`} className="tpl-tile">
      <span className="tpl-poster">
        <Image
          src={posterSrc(t.id)}
          alt=""
          width={390}
          height={844}
          sizes="(max-width: 640px) 50vw, (max-width: 980px) 33vw, 240px"
          loading={eager ? "eager" : undefined}
          fetchPriority={eager ? "high" : undefined}
        />
      </span>
      <span className="tpl-name">
        {t.name}
        {t.isNew ? <span className="tpl-new">New</span> : null}
      </span>
      <span className="tpl-for">{blurb ?? t.bestFor}</span>
    </Link>
  );
}
