import { DEFAULT_PRICE_SHAPE, type PriceListShape } from "@/lib/price-list";

/**
 * /pricing while the admin's prices load. Grey bars in the price list's boxes (the same grid, rows and
 * gaps), so nothing below jumps when the real list streams in. Bars only, never names or prices: a
 * price shown here could differ from what the client is charged. Screen readers hear "Loading prices…".
 * A server component: no JavaScript ships for it. The shimmer is .skeleton (globals.css), which stops
 * for people who turn off motion.
 */
export function PriceSkeleton({ shape = DEFAULT_PRICE_SHAPE }: { shape?: PriceListShape }) {
  const count = (n: number) => Array.from({ length: n }, (_, i) => i);
  return (
    <div className="price-skel">
      <p className="sr-only">Loading prices…</p>
      <div aria-hidden="true">
        {shape.included > 0 ? (
          <div className="gallery-group">
            <span className="skeleton sk-h2" />
            <ul className="gallery-grid">
              {count(shape.included).map((i) => (
                <li key={i} className="sk-tile">
                  <span className="tpl-poster">
                    <span className="skeleton sk-fill" />
                  </span>
                  {/* The real text's classes give each bar that text's size and line height at every width. */}
                  <span className="skeleton tpl-name sk-line" />
                  <span className="skeleton tpl-for sk-line sk-for" />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {shape.groups.map((rows, g) => (
          <div key={g} className="gallery-group">
            <span className="skeleton sk-h2 sk-price" />
            <ul className="price-rows">
              {count(rows).map((i) => (
                <li key={i}>
                  <span className="sk-cell">
                    <span className="skeleton sk-row-name" />
                  </span>
                  <span className="sk-lines">
                    <span className="skeleton sk-row-text" />
                    <span className="skeleton sk-row-text sk-wrap" />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
