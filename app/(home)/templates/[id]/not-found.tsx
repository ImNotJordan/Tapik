import Link from "next/link";
import { SiteNav, SiteShell } from "@/components/home/site-chrome";

/*
 * A template page that isn't there: an unknown id, a template made for one client, or a design the
 * admin hid from clients (page.tsx, MoreLikeThis). Points to the designs on offer instead of the
 * card-link message the rest of the site shows (app/not-found.tsx).
 */
export default function TemplateNotFound() {
  return (
    <SiteShell>
      <SiteNav current="templates" />
      <main className="gallery">
        <header className="gallery-head">
          <h1>This design isn’t available</h1>
          <p className="lede">It may have been renamed, or it isn’t on offer right now. The templates page has every design you can order.</p>
          <p className="tpl-all">
            <Link href="/templates" className="text-link">
              See the templates
            </Link>
          </p>
        </header>
      </main>
    </SiteShell>
  );
}
