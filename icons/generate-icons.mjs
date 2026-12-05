/*
 * TAG-VARIANT candidate for the Pixel Lens mark (2026-12-05).
 *
 * Idea taken from the helper logos: Google Tag Assistant is a TAG shape with
 * a magnifier on it; Meta Pixel Helper is a solid square with white </>;
 * Pinterest Tag Helper is its platform mark (pin) flanked by < >. The shared
 * formula: ONE container shape + ONE inspect/code element, flat, two colours.
 *
 * This variant applies it to Pixel Lens: the container IS a tag silhouette
 * (navy, pointed right end, punched hole), the inspect element is the emerald
 * lens, and the pixels live inside the lens — tag + lens + pixels, two
 * colours, nothing borrowed (no Meta blue, no Pinterest pin, no Google blue).
 *
 * This is the SHIPPED Pixel Lens mark (owner pick 2026-12-05): the container
 * IS a tag silhouette (navy, pointed right end, punched hole), the inspect
 * element is the emerald lens, and the pixels live inside the lens — tag +
 * lens + pixels, two colours. Writes the shipped icons in this folder.
 * Run: node icons/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const NAVY = [2, 6, 23];        // #020617
const EMERALD = [52, 211, 153]; // #34d399
const EMERALD_DIM = [16, 185, 129]; // #10b981
const EMERALD_DEEP = [5, 150, 105]; // #059669

/* ---------- PNG encoding (same as generate-icons.mjs) ---------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- drawing ---------- */

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// Sign test for point-in-triangle.
function sign(px, py, ax, ay, bx, by) {
  return (px - bx) * (ay - by) - (ax - bx) * (py - by);
}
function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = sign(px, py, ax, ay, bx, by);
  const d2 = sign(px, py, bx, by, cx, cy);
  const d3 = sign(px, py, cx, cy, ax, ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function renderIcon(size) {
  const SS = 4;
  const S = size * SS;
  const halfThick = S * 0.042; // lens ring / handle half-thickness

  // Tag silhouette (axis-aligned, canvas space): rect + right point + hole.
  const tagX0 = S * 0.06, tagX1 = S * 0.68;
  const tagY0 = S * 0.24, tagY1 = S * 0.76;
  const apexX = S * 0.94, apexY = S * 0.50;
  const holeX = S * 0.18, holeY = S * 0.50, holeR = S * 0.045;

  // Lens over the tag's left-centre.
  const cx = S * 0.45, cy = S * 0.42, ringR = S * 0.17;
  // Handle: shallow down-right, ends inside the tag's point.
  const hx1 = cx + ringR * 0.9, hy1 = cy + ringR * 0.44;
  const hx2 = S * 0.78, hy2 = S * 0.582;

  // 2x2 pixel grid inside the lens.
  const cell = S * 0.085, gap = S * 0.028;
  const grid = [
    { dx: -1, dy: -1, col: EMERALD },
    { dx: 1, dy: -1, col: EMERALD_DIM },
    { dx: -1, dy: 1, col: EMERALD_DEEP },
    { dx: 1, dy: 1, col: null }, // outline-only pixel
  ];

  const hi = new Float32Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const px = x + 0.5, py = y + 0.5;
      // Tag body?
      const inRect = px >= tagX0 && px < tagX1 && py >= tagY0 && py < tagY1;
      const inPoint = inTriangle(px, py, tagX1, tagY0, tagX1, tagY1, apexX, apexY);
      const inHole = Math.hypot(px - holeX, py - holeY) < holeR;
      if ((!inRect && !inPoint) || inHole) {
        hi[i + 3] = 0; // transparent outside the tag / inside the hole
        continue;
      }
      let col = NAVY;
      // Pixel grid (inside the lens).
      for (const g of grid) {
        const gx0 = cx + g.dx * (cell / 2 + gap / 2) - cell / 2;
        const gy0 = cy + g.dy * (cell / 2 + gap / 2) - cell / 2;
        const inCell = px >= gx0 && px < gx0 + cell && py >= gy0 && py < gy0 + cell;
        if (!inCell) continue;
        if (g.col) { col = g.col; break; }
        const border = S * 0.016;
        const onEdge = px < gx0 + border || px >= gx0 + cell - border ||
                       py < gy0 + border || py >= gy0 + cell - border;
        if (onEdge) col = EMERALD;
        break;
      }
      // Lens ring + handle, emerald on the navy tag.
      if (Math.abs(Math.hypot(px - cx, py - cy) - ringR) <= halfThick) col = EMERALD;
      if (distToSegment(px, py, hx1, hy1, hx2, hy2) <= halfThick) col = EMERALD;
      hi[i] = col[0]; hi[i + 1] = col[1]; hi[i + 2] = col[2]; hi[i + 3] = 255;
    }
  }
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const j = ((y * SS + sy) * S + (x * SS + sx)) * 4;
          r += hi[j]; g += hi[j + 1]; b += hi[j + 2]; a += hi[j + 3];
        }
      }
      const n = SS * SS, o = (y * size + x) * 4;
      out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n); out[o + 3] = Math.round(a / n);
    }
  }
  return encodePNG(size, out);
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = here;
mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  const file = join(outDir, `icon${size}.png`);
  writeFileSync(file, renderIcon(size));
  console.log(`wrote ${file}`);
}
