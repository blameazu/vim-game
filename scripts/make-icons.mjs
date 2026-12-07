// Draws the app icon (">_" on a dark square) as PNG files. Run: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const BG = [0x0f, 0x12, 0x16];
const FG = [0x7e, 0xe7, 0x87];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (const b of buf) {
    c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function icon(size) {
  const px = new Uint8Array(size * size * 3);
  const set = (x, y, c) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    px.set(c, (y * size + x) * 3);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) set(x, y, BG);
  const u = size / 16;
  const t = Math.max(1, Math.round(u * 1.4)); // stroke width
  // ">" from (4,5) to (7.5,8) to (4,11)
  const line = (x0, y0, x1, y1) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * u * 2);
    for (let i = 0; i <= steps; i++) {
      const x = (x0 + ((x1 - x0) * i) / steps) * u;
      const y = (y0 + ((y1 - y0) * i) / steps) * u;
      for (let dy = -t / 2; dy < t / 2; dy++) for (let dx = -t / 2; dx < t / 2; dx++) set(Math.round(x + dx), Math.round(y + dy), FG);
    }
  };
  line(4, 5, 7.5, 8);
  line(7.5, 8, 4, 11);
  // "_" cursor block
  for (let y = Math.round(10.2 * u); y < Math.round(11.6 * u); y++) for (let x = Math.round(8.5 * u); x < Math.round(12.5 * u); x++) set(x, y, FG);

  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    Buffer.from(px.buffer, y * size * 3, size * 3).copy(raw, y * (size * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) writeFileSync(`public/icon-${size}.png`, icon(size));
console.log('icons written');
