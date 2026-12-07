/**
 * A card's image `sizes` describe the visitor's screen ("100vw", "(min-width:
 * 1024px) 40vw, 100vw"). Inside a device frame (the home page phones, the editor
 * preview) the card is laid out at the frame's width, not the browser's, so those
 * sizes would download a photo sized for the whole browser window.
 *
 * sizesInFrame resolves them against the frame width instead: the media
 * conditions are checked against it and vw becomes a share of it.
 * Anything it can't read (calc(), other conditions) is returned unchanged.
 */
export function sizesInFrame(sizes: string, frameWidth: number): string {
  for (const part of sizes.split(",")) {
    const m = /^\s*(?:\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)\s+)?(\S+)\s*$/.exec(part);
    if (!m) return sizes;
    const [, kind, bound, length] = m;
    if (kind && !(kind === "min" ? frameWidth >= Number(bound) : frameWidth <= Number(bound))) continue;
    const vw = /^(\d+(?:\.\d+)?)vw$/.exec(length);
    if (vw) return `${Math.ceil((frameWidth * Number(vw[1])) / 100)}px`;
    return /^\d+(?:\.\d+)?px$/.test(length) ? length : sizes;
  }
  return sizes;
}
