import type { ReactNode } from "react";
import { galleryByCategory } from "@/lib/gallery";
import type { TemplateManifest } from "@/templates/types";

/**
 * Loading skeletons for the design lists on the public pages (/templates, each template's "More like
 * this", /for/…), shown while the designs on show are read (lib/services/public-gallery.ts).
 * They are drawn from the full gallery in the code, so when nothing is hidden the page doesn't move
 * when the list arrives: the boxes use the real classes, and each text bar covers the shape of the
 * real text (textShape, drawn by CSS from data-shape), so it wraps onto as many lines.
 * No design's name or wording is in them. Server components: no JavaScript ships for them.
 * The shimmer is .skeleton (globals.css), which stops for people who turn off motion.
 */

/**
 * "Real estate agents." → "Rael aeestt .aegnst": each word's letters in alphabetical order. The same
 * letters take the same width, so the bar wraps like the real text (x's alone run wider), but no word is left.
 */
export function textShape(text: string): string {
  return text.replace(/\S+/g, (word) => [...word].sort().join(""));
}

/** Screen readers hear `label`; the bars are hidden from them. */
export function SkeletonFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="skel">
      <p className="sr-only">{label}</p>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

/** What a tile's skeleton needs: the texts it stands in for (drawn as their shapes) and whether it has the New badge. */
export type TileShape = { name: string; isNew?: boolean; blurb: string };

/** A template's tile shape; `blurb` replaces the line under the name, as on the tile. */
export function tileShape(t: TemplateManifest, blurb = t.bestFor): TileShape {
  return { name: t.name, isNew: t.isNew, blurb };
}

/**
 * Template tiles (components/home/template-tile.tsx) as bars: the poster box, then a bar on each line of
 * the name (and the New badge's pill) and of the line under it, so a long name wraps here as it will there.
 */
export function SkeletonTiles({ tiles }: { tiles: readonly TileShape[] }) {
  return (
    <ul className="gallery-grid">
      {tiles.map((tile, i) => (
        <li key={i} className="sk-tile">
          <span className="tpl-poster">
            <span className="skeleton sk-fill" />
          </span>
          <span className="tpl-name">
            <span>
              <span className="skeleton sk-text" data-shape={textShape(tile.name)} />
            </span>
            {tile.isNew ? <span className="skeleton tpl-new" data-shape="New" /> : null}
          </span>
          <span className="tpl-for">
            <span className="skeleton sk-text" data-shape={textShape(tile.blurb)} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Counts and text shapes only: each category's name and its tiles. */
export type GalleryShape = { category: string; tiles: TileShape[] }[];

export const DEFAULT_GALLERY_SHAPE: GalleryShape = galleryByCategory().map((g) => ({
  category: g.category,
  tiles: g.templates.map((t) => tileShape(t)),
}));

/** /templates while the designs on show load: the category links, then each category's tiles. */
export function GallerySkeleton({ shape = DEFAULT_GALLERY_SHAPE }: { shape?: GalleryShape }) {
  return (
    <SkeletonFrame label="Loading designs…">
      <div className="gallery-jump">
        {shape.map((g) => (
          // The category name sizes the link; it is a category, not a design, so it is not hidden.
          <span key={g.category} className="skeleton sk-chip" data-shape={g.category}>
            <span data-shape={String(g.tiles.length)} />
          </span>
        ))}
      </div>
      {shape.map((g) => (
        <div key={g.category} className="gallery-group">
          <span className="skeleton sk-h2" />
          <SkeletonTiles tiles={g.tiles} />
        </div>
      ))}
    </SkeletonFrame>
  );
}
