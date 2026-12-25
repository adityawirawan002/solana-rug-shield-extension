#!/usr/bin/env node
/**
 * Pure Node zero-dependency PNG generator for Solana Rug-Shield icons
 * (16x16, 32x32, 48x48, 128x128). Dark #090D14 rounded badge with
 * Solana-emerald (#14F195) to violet (#9945FF) shield emblem.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const iconsDir = join(root, "icons");

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", Buffer.alloc(0))
  ]);
}

function blendPixel(buf, idx, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  const dstA = buf[idx + 3] / 255;
  const outA = alpha + dstA * (1 - alpha);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * alpha + buf[idx] * dstA * (1 - alpha)) / outA);
  buf[idx + 1] = Math.round((g * alpha + buf[idx + 1] * dstA * (1 - alpha)) / outA);
  buf[idx + 2] = Math.round((b * alpha + buf[idx + 2] * dstA * (1 - alpha)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function distSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const denom = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / denom));
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

function renderShieldIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const radius = size * 0.22;
  const pad = size * 0.04;
  const borderW = Math.max(1, size * 0.045);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const qx = Math.abs(x - cx) - (size / 2 - pad - radius);
      const qy = Math.abs(y - cy) - (size / 2 - pad - radius);
      const distRect =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        radius;

      if (distRect <= 0.5) {
        const cov = Math.max(0, Math.min(1, 0.5 - distRect));
        // Dark background #090D14
        blendPixel(rgba, idx, 9, 13, 20, cov);
        if (distRect > -borderW) {
          blendPixel(rgba, idx, 36, 48, 68, cov * 0.9);
        }

        // Normalized coordinates [-1, 1]
        const nx = (x - cx) / (size * 0.5);
        const ny = (y - cy) / (size * 0.5);

        // Shield polygon test (symmetric around x=0)
        const ax = Math.abs(nx);
        let halfWidth = -1;
        if (ny >= -0.62 && ny <= 0.05) {
          // Top arched crown down to shoulder
          const topEdge = -0.62 + 0.14 * (ax / 0.58);
          if (ny >= topEdge) {
            halfWidth = 0.58;
          }
        } else if (ny > 0.05 && ny <= 0.68) {
          // Tapered lower shield to bottom point (0, 0.68)
          const t = (ny - 0.05) / (0.68 - 0.05);
          halfWidth = 0.58 * (1 - t * t * 0.45 - t * 0.55);
        }

        if (halfWidth > 0 && ax <= halfWidth) {
          // Solana emerald -> violet gradient
          const gMix = Math.max(0, Math.min(1, (nx + ny + 1.2) / 2.4));
          const sr = Math.round(20 * (1 - gMix) + 153 * gMix);
          const sg = Math.round(241 * (1 - gMix) + 69 * gMix);
          const sb = Math.round(149 * (1 - gMix) + 255 * gMix);

          const edgeDist = halfWidth - ax;
          const isOutline = edgeDist < 0.13 || ny > 0.56 || ny < -0.5;
          blendPixel(rgba, idx, sr, sg, sb, isOutline ? 0.95 : 0.24);
        }

        // Crisp inner checkmark in bright emerald
        const d1 = distSegment(nx, ny, -0.24, 0.02, -0.04, 0.22);
        const d2 = distSegment(nx, ny, -0.04, 0.22, 0.28, -0.18);
        const stroke = Math.max(0.085, 1.35 / size);
        const dCheck = Math.min(d1, d2);
        if (dCheck <= stroke) {
          const a = Math.max(0, Math.min(1, (stroke - dCheck) / (stroke * 0.55)));
          blendPixel(rgba, idx, 20, 241, 149, a);
        }
      }
    }
  }
  return encodePngRgba(size, size, rgba);
}

await mkdir(iconsDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  const png = renderShieldIcon(size);
  const outPath = join(iconsDir, `icon-${size}.png`);
  await writeFile(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
