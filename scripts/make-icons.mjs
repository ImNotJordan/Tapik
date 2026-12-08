// The site's icons, drawn from the Tapik mark (logo option C, "Signal-t": the t with two tap waves).
//
//   app/icon.svg                  browser tabs (modern browsers)
//   app/favicon.ico               16, 32 and 48 px: older browsers and Google's search results
//   app/apple-icon.png            180 px: iPhone home screen (iOS rounds the corners itself)
//   public/brand/tapik-icon-512.png  the logo in the home page's structured data
//
// The mark sits on a solid tile so it shows on light and dark tabs alike.
// Re-run after changing the mark or colours:  node scripts/make-icons.mjs
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const INK = "#14161B"; // tile
const PAPER = "#F4F3EF"; // the t
const SIGNAL = "#FF5A36"; // the waves

// The mark's paths, as drawn in its source file (88 × 112, shifted up 2). Ink extent: x 4–84, y 4–108.
const MARK = `<g transform="translate(0 -2)" fill="none" stroke-linecap="round">
  <path d="M30 14 V84 Q30 102 50 102" stroke="${PAPER}" stroke-width="16"/>
  <path d="M12 44 H46" stroke="${PAPER}" stroke-width="16"/>
  <path d="M60 32 Q70 44 60 56" stroke="${SIGNAL}" stroke-width="8"/>
  <path d="M72 22 Q88 44 72 66" stroke="${SIGNAL}" stroke-width="8"/>
</g>`;

/** A 128-unit tile with the mark centred at `height` units tall; `radius` rounds the tile. */
function tile({ height, radius }) {
  const s = height / 104;
  const x = (128 - 80 * s) / 2 - 4 * s;
  const y = (128 - 104 * s) / 2 - 4 * s;
  const r = (n) => Math.round(n * 1000) / 1000;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<rect width="128" height="128" rx="${radius}" fill="${INK}"/>
<g transform="translate(${r(x)} ${r(y)}) scale(${r(s)})">
${MARK}
</g>
</svg>
`;
}

const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * (size / 128) * 4 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

/** An .ico holding PNG images (supported by every current browser and by Windows since Vista). */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e);
    head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2);
    head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const root = process.cwd();
const write = (rel, data) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  console.log(`${rel}  ${Math.round(data.length / 102.4) / 10} KB`);
};

// Tabs: rounded tile. The smallest sizes get a bigger mark so the waves survive.
write("app/icon.svg", tile({ height: 96, radius: 28 }));
write(
  "app/favicon.ico",
  ico([
    { size: 16, data: await png(tile({ height: 108, radius: 24 }), 16) },
    { size: 32, data: await png(tile({ height: 104, radius: 26 }), 32) },
    { size: 48, data: await png(tile({ height: 96, radius: 28 }), 48) },
  ]),
);
// Square tiles: iOS and Google round or crop these themselves, so the mark keeps clear space.
write("app/apple-icon.png", await png(tile({ height: 84, radius: 0 }), 180));
write("public/brand/tapik-icon-512.png", await png(tile({ height: 80, radius: 0 }), 512));
