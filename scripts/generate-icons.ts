import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';

// 生成纯正合法的 PNG PWA 图标（珊瑚橘圆角渐变 + 白色 Z 字母）
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function generateZestIconPng(size: number, outPath: string): void {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const stroke = size * 0.085;
  const left = size * 0.31;
  const right = size * 0.69;
  const top = size * 0.33;
  const bottom = size * 0.67;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x += 1) {
      const idx = rowStart + 1 + x * 4;
      const t = (x + y) / (2 * size);
      let r = Math.round(255);
      let g = Math.round(126 - 39 * t);
      let b = Math.round(95 - 44 * t);

      const d1 = distToSegment(x, y, left, top, right, top);
      const d2 = distToSegment(x, y, right, top, left, bottom);
      const d3 = distToSegment(x, y, left, bottom, right, bottom);
      const minD = Math.min(d1, d2, d3);

      if (minD <= stroke * 0.5) {
        r = 255;
        g = 253;
        b = 249;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

const pubDir = path.resolve(import.meta.dir, '..', 'apps', 'web', 'public');
generateZestIconPng(192, path.join(pubDir, 'icon-192.png'));
generateZestIconPng(512, path.join(pubDir, 'icon-512.png'));
generateZestIconPng(180, path.join(pubDir, 'apple-touch-icon.png'));
console.log('[icons] generated PWA icons in', pubDir);
