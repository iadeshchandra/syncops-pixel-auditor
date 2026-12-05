/*
 * Icon generator for Pixel Lens by SyncOps.
 *
 * Dependency-free: rasterises the emerald "pulse" mark on a deep-navy rounded
 * square at 4x supersampling, then encodes real PNGs with node's built-in
 * zlib (hand-rolled IHDR/IDAT/IEND chunks + CRC32). No canvas, no ImageMagick.
 *
 * Run: node icons/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const NAVY = [2, 6, 23];        // #020617
const EMERALD = [52, 211, 153]; // #34d399

/* ---------- PNG encoding ---------- */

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
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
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

function insideRoundedRect(x, y, s, r) {
  const cx = Math.max(r, Math.min(s - r, x));
  const cy = Math.max(r, Math.min(s - r, y));
  return Math.hypot(x - cx, y - cy) <= r || (x >= r && x <= s - r) || (y >= r && y <= s - r);
}

function renderIcon(size) {
  const SS = 4; // supersampling factor
  const S = size * SS;
  const radius = S * 0.24;
  const halfThick = S * 0.052;
  // Pulse polyline, normalised to the canvas (matches the popup SVG mark).
  const pts = [
    [0.10, 0.56], [0.33, 0.56], [0.42, 0.30],
    [0.56, 0.76], [0.65, 0.56], [0.90, 0.56]
  ].map(([x, y]) => [x * S, y * S]);

  const hi = new Float32Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      if (!insideRoundedRect(x + 0.5, y + 0.5, S, radius)) {
        hi[i + 3] = 0; // transparent outside the rounded square
        continue;
      }
      let d = Infinity;
      for (let p = 0; p < pts.length - 1; p++) {
        d = Math.min(d, distToSegment(x + 0.5, y + 0.5, ...pts[p], ...pts[p + 1]));
      }
      const col = d <= halfThick ? EMERALD : NAVY;
      hi[i] = col[0]; hi[i + 1] = col[1]; hi[i + 2] = col[2]; hi[i + 3] = 255;
    }
  }
  // Box-downsample to final size.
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
for (const size of [16, 32, 48, 128]) {
  const file = join(here, `icon${size}.png`);
  writeFileSync(file, renderIcon(size));
  console.log(`wrote ${file}`);
}
