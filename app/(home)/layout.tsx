import "@/components/home/landing.css";
import "@/components/home/gallery.css";

/** The public site (home page and template gallery): one stylesheet set, the same header and footer. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
