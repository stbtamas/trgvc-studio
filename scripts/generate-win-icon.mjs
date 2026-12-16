import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_PNG = path.join(ROOT_DIR, 'public', 'pwa-512x512.png');
const OUT_DIR = path.join(ROOT_DIR, 'build-resources');
const OUT_ICO = path.join(OUT_DIR, 'icon.ico');
const OUT_ICNS = path.join(OUT_DIR, 'icon.icns');
const OUT_LINUX_PNG = path.join(OUT_DIR, '512x512.png');
const OUT_INSTALLER_SIDEBAR = path.join(OUT_DIR, 'installerSidebar.bmp');
const OUT_UNINSTALLER_SIDEBAR = path.join(OUT_DIR, 'uninstallerSidebar.bmp');
const OUT_INSTALLER_HEADER = path.join(OUT_DIR, 'installerHeader.bmp');

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Standard IEEE 802.3 CRC32 table for valid PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngToRgba(pngBuf) {
  if (!pngBuf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Source icon is not a valid PNG file.');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  let offset = 8;
  while (offset + 8 <= pngBuf.length) {
    const length = pngBuf.readUInt32BE(offset);
    const type = pngBuf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = pngBuf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(
      `Unsupported PNG format (${width}x${height}, bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}).`
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const raw = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const srcRow = y * (stride + 1) + 1;
    const dstRow = y * stride;

    for (let x = 0; x < stride; x++) {
      const filt = inflated[srcRow + x];
      const a = x >= bpp ? raw[dstRow + x - bpp] : 0;
      const b = y > 0 ? raw[dstRow - stride + x] : 0;
      const c = x >= bpp && y > 0 ? raw[dstRow - stride + x - bpp] : 0;

      let val;
      switch (filter) {
        case 0:
          val = filt;
          break;
        case 1:
          val = (filt + a) & 0xff;
          break;
        case 2:
          val = (filt + b) & 0xff;
          break;
        case 3:
          val = (filt + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          val = (filt + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG scanline filter type: ${filter}`);
      }
      raw[dstRow + x] = val;
    }
  }

  const rgba = Buffer.alloc(width * height * 4);
  if (bpp === 4) {
    raw.copy(rgba);
  } else {
    for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
      rgba[j] = raw[i];
      rgba[j + 1] = raw[i + 1];
      rgba[j + 2] = raw[i + 2];
      rgba[j + 3] = 255;
    }
  }

  return { width, height, rgba };
}

function resizeRgbaAreaAverage(src, targetSize) {
  const dst = Buffer.alloc(targetSize * targetSize * 4);
  const scaleX = src.width / targetSize;
  const scaleY = src.height / targetSize;

  for (let ty = 0; ty < targetSize; ty++) {
    const sy0 = Math.floor(ty * scaleY);
    const sy1 = Math.max(sy0 + 1, Math.min(src.height, Math.round((ty + 1) * scaleY)));
    for (let tx = 0; tx < targetSize; tx++) {
      const sx0 = Math.floor(tx * scaleX);
      const sx1 = Math.max(sx0 + 1, Math.min(src.width, Math.round((tx + 1) * scaleX)));

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;

      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const idx = (sy * src.width + sx) * 4;
          r += src.rgba[idx];
          g += src.rgba[idx + 1];
          b += src.rgba[idx + 2];
          a += src.rgba[idx + 3];
          count++;
        }
      }

      const outIdx = (ty * targetSize + tx) * 4;
      dst[outIdx] = Math.round(r / count);
      dst[outIdx + 1] = Math.round(g / count);
      dst[outIdx + 2] = Math.round(b / count);
      dst[outIdx + 3] = Math.round(a / count);
    }
  }

  return { width: targetSize, height: targetSize, rgba: dst };
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(img) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0);
  ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = img.width * 4;
  const scanlines = Buffer.alloc(img.height * (stride + 1));
  for (let y = 0; y < img.height; y++) {
    scanlines[y * (stride + 1)] = 0; // None filter
    img.rgba.copy(scanlines, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(scanlines, { level: 9 });

  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeMultiSizeIco(pngEntries) {
  const count = pngEntries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  // ICONDIR
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(count, 4);

  let dataOffset = headerSize;
  for (let i = 0; i < count; i++) {
    const { size, png } = pngEntries[i];
    const entryOffset = 6 + i * 16;
    header[entryOffset] = size >= 256 ? 0 : size;
    header[entryOffset + 1] = size >= 256 ? 0 : size;
    header[entryOffset + 2] = 0; // color palette
    header[entryOffset + 3] = 0; // reserved
    header.writeUInt16LE(1, entryOffset + 4); // planes
    header.writeUInt16LE(32, entryOffset + 6); // bpp
    header.writeUInt32LE(png.length, entryOffset + 8);
    header.writeUInt32LE(dataOffset, entryOffset + 12);
    dataOffset += png.length;
  }

  return Buffer.concat([header, ...pngEntries.map((e) => e.png)]);
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function createCanvasRgb(width, height, r = 0, g = 0, b = 0) {
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = r;
    rgb[i + 1] = g;
    rgb[i + 2] = b;
  }
  return { width, height, rgb };
}

function blendPixel(canvas, x, y, r, g, b, alpha) {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height || alpha <= 0) return;
  const a = Math.max(0, Math.min(1, alpha));
  const idx = (y * canvas.width + x) * 3;
  canvas.rgb[idx] = clampByte(canvas.rgb[idx] * (1 - a) + r * a);
  canvas.rgb[idx + 1] = clampByte(canvas.rgb[idx + 1] * (1 - a) + g * a);
  canvas.rgb[idx + 2] = clampByte(canvas.rgb[idx + 2] * (1 - a) + b * a);
}

function signedDistanceRoundedRect(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - (halfW - radius);
  const dy = Math.abs(py - cy) - (halfH - radius);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - radius;
}

function drawRoundedRect(canvas, x, y, w, h, radius, fillRgb, fillAlpha, borderRgb = null, borderAlpha = 0) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const halfW = w / 2;
  const halfH = h / 2;
  const x0 = Math.max(0, Math.floor(x - 2));
  const y0 = Math.max(0, Math.floor(y - 2));
  const x1 = Math.min(canvas.width - 1, Math.ceil(x + w + 2));
  const y1 = Math.min(canvas.height - 1, Math.ceil(y + h + 2));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const d = signedDistanceRoundedRect(px + 0.5, py + 0.5, cx, cy, halfW, halfH, radius);
      if (d < 0.75) {
        const cov = Math.max(0, Math.min(1, 0.75 - d));
        if (fillAlpha > 0) {
          blendPixel(canvas, px, py, fillRgb[0], fillRgb[1], fillRgb[2], fillAlpha * cov);
        }
        if (borderRgb && borderAlpha > 0 && d > -1.35) {
          const borderCov = Math.max(0, Math.min(1, (d + 1.35) / 1.0)) * cov;
          blendPixel(canvas, px, py, borderRgb[0], borderRgb[1], borderRgb[2], borderAlpha * borderCov);
        }
      }
    }
  }
}

function compositeRgba(canvas, src, offsetX, offsetY, opacity = 1, clipRoundedRadius = 0) {
  const cx = offsetX + src.width / 2;
  const cy = offsetY + src.height / 2;
  const halfW = src.width / 2;
  const halfH = src.height / 2;

  for (let sy = 0; sy < src.height; sy++) {
    const dy = offsetY + sy;
    if (dy < 0 || dy >= canvas.height) continue;
    for (let sx = 0; sx < src.width; sx++) {
      const dx = offsetX + sx;
      if (dx < 0 || dx >= canvas.width) continue;
      let mask = 1;
      if (clipRoundedRadius > 0) {
        const dist = signedDistanceRoundedRect(dx + 0.5, dy + 0.5, cx, cy, halfW, halfH, clipRoundedRadius);
        if (dist >= 0.75) continue;
        mask = Math.max(0, Math.min(1, 0.75 - dist));
      }
      const idx = (sy * src.width + sx) * 4;
      const a = (src.rgba[idx + 3] / 255) * opacity * mask;
      if (a <= 0) continue;
      blendPixel(canvas, dx, dy, src.rgba[idx], src.rgba[idx + 1], src.rgba[idx + 2], a);
    }
  }
}

/**
 * Encodes an RGB canvas into a standard uncompressed 24-bit Windows BMP (BITMAPINFOHEADER),
 * which is the exact format required by NSIS MUI2 for installerSidebar and installerHeader.
 */
function encodeRgbToBmp24(canvas) {
  const { width, height, rgb } = canvas;
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelDataSize = rowSize * height;
  const fileHeaderSize = 14;
  const dibHeaderSize = 40;
  const fileSize = fileHeaderSize + dibHeaderSize + pixelDataSize;
  const buf = Buffer.alloc(fileSize);

  // BITMAPFILEHEADER (14 bytes)
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt16LE(0, 6);
  buf.writeUInt16LE(0, 8);
  buf.writeUInt32LE(fileHeaderSize + dibHeaderSize, 10);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(dibHeaderSize, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22); // positive = bottom-up scanlines (NSIS standard)
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(24, 28); // 24-bit RGB
  buf.writeUInt32LE(0, 30); // BI_RGB (uncompressed)
  buf.writeUInt32LE(pixelDataSize, 34);
  buf.writeInt32LE(2835, 38); // 72 DPI horizontal
  buf.writeInt32LE(2835, 42); // 72 DPI vertical
  buf.writeUInt32LE(0, 46);
  buf.writeUInt32LE(0, 50);

  // Pixel data: bottom-up, BGR order, 4-byte padded rows
  const pixelOffset = fileHeaderSize + dibHeaderSize;
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    const dstRow = pixelOffset + y * rowSize;
    for (let x = 0; x < width; x++) {
      const srcIdx = (srcY * width + x) * 3;
      const dstIdx = dstRow + x * 3;
      buf[dstIdx] = rgb[srcIdx + 2]; // B
      buf[dstIdx + 1] = rgb[srcIdx + 1]; // G
      buf[dstIdx + 2] = rgb[srcIdx]; // R
    }
  }

  return buf;
}

/**
 * Generates the 164x314 dark studio sidebar BMP for the NSIS Welcome & Finish pages.
 */
function buildNsisSidebarBmp(decodedIcon, variant = 'install') {
  const width = 164;
  const height = 314;
  const canvas = createCanvasRgb(width, height, 8, 11, 18);
  const isInstall = variant === 'install';

  const primaryAccent = isInstall ? [99, 102, 241] : [100, 116, 139]; // Indigo-500 / Slate-500
  const secondaryAccent = isInstall ? [56, 189, 248] : [148, 163, 184]; // Sky-400 / Slate-400

  // 1. Deep obsidian studio gradient + subtle radial atmosphere + architectural micro-grid
  for (let y = 0; y < height; y++) {
    const ty = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const tx = x / (width - 1);
      // Base dark obsidian vertical gradient (#090c14 -> #0f1628 -> #070a11)
      const mid = Math.sin(ty * Math.PI);
      let r = 8 + mid * 8 + tx * 3;
      let g = 11 + mid * 10 + tx * 4;
      let b = 18 + mid * 18 + tx * 6;

      // Top-right soft studio accent aura
      const d1 = Math.hypot((x - 136) / 115, (y - 62) / 115);
      const glow1 = Math.max(0, 1 - d1);
      const g1 = glow1 * glow1 * (isInstall ? 0.28 : 0.16);
      r += primaryAccent[0] * g1;
      g += primaryAccent[1] * g1;
      b += primaryAccent[2] * g1;

      // Lower-left soft cyan studio bloom
      const d2 = Math.hypot((x - 24) / 110, (y - 248) / 110);
      const glow2 = Math.max(0, 1 - d2);
      const g2 = glow2 * glow2 * (isInstall ? 0.2 : 0.1);
      r += secondaryAccent[0] * g2;
      g += secondaryAccent[1] * g2;
      b += secondaryAccent[2] * g2;

      // Precision subtle 20px studio grid lines
      if (x % 20 === 0 || y % 20 === 0) {
        r += 5;
        g += 7;
        b += 11;
      }

      const idx = (y * width + x) * 3;
      canvas.rgb[idx] = clampByte(r);
      canvas.rgb[idx + 1] = clampByte(g);
      canvas.rgb[idx + 2] = clampByte(b);
    }
  }

  // 2. Top 3px signature accent bar (left-to-right gradient)
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < width; x++) {
      const t = x / (width - 1);
      const r = primaryAccent[0] * (1 - t) + secondaryAccent[0] * t;
      const g = primaryAccent[1] * (1 - t) + secondaryAccent[1] * t;
      const b = primaryAccent[2] * (1 - t) + secondaryAccent[2] * t;
      blendPixel(canvas, x, y, r, g, b, 0.95);
    }
  }

  // 3. Soft circular radial halo behind the studio badge
  const badgeCx = Math.floor(width / 2);
  const badgeCy = 108;
  for (let y = 38; y <= 178; y++) {
    for (let x = 12; x <= width - 12; x++) {
      const dist = Math.hypot(x - badgeCx, y - badgeCy);
      if (dist < 66) {
        const f = Math.pow(1 - dist / 66, 2.2) * (isInstall ? 0.24 : 0.12);
        blendPixel(canvas, x, y, primaryAccent[0], primaryAccent[1], primaryAccent[2], f);
      }
    }
  }

  // 4. Frosted obsidian emblem tile + crisp composited TRGVC Studio logo
  const tileSize = 86;
  const tileX = Math.floor((width - tileSize) / 2);
  const tileY = badgeCy - Math.floor(tileSize / 2);
  drawRoundedRect(
    canvas,
    tileX,
    tileY,
    tileSize,
    tileSize,
    18,
    [15, 21, 36],
    0.92,
    [165, 180, 252],
    isInstall ? 0.28 : 0.16
  );

  const iconSize = 68;
  const resizedIcon = resizeRgbaAreaAverage(decodedIcon, iconSize);
  compositeRgba(
    canvas,
    resizedIcon,
    Math.floor((width - iconSize) / 2),
    badgeCy - Math.floor(iconSize / 2),
    isInstall ? 1 : 0.88,
    12
  );

  // 5. Minimal studio spectrum equalizer motif in the lower band
  const barHeights = [14, 24, 38, 22, 48, 62, 34, 54, 42, 26, 36, 18, 12];
  const barWidth = 6;
  const barGap = 4;
  const totalBarsW = barHeights.length * barWidth + (barHeights.length - 1) * barGap;
  const barsStartX = Math.floor((width - totalBarsW) / 2);
  const baselineY = 266;

  // Baseline hairline
  for (let x = 18; x < width - 18; x++) {
    blendPixel(canvas, x, baselineY + 1, 148, 163, 184, 0.18);
  }

  for (let i = 0; i < barHeights.length; i++) {
    const h = barHeights[i];
    const bx = barsStartX + i * (barWidth + barGap);
    const t = i / (barHeights.length - 1);
    const barR = primaryAccent[0] * (1 - t) + secondaryAccent[0] * t;
    const barG = primaryAccent[1] * (1 - t) + secondaryAccent[1] * t;
    const barB = primaryAccent[2] * (1 - t) + secondaryAccent[2] * t;

    drawRoundedRect(canvas, bx, baselineY - h, barWidth, h, 3, [barR, barG, barB], isInstall ? 0.85 : 0.45);
    // Subtle reflection below baseline
    const refH = Math.max(4, Math.round(h * 0.24));
    drawRoundedRect(canvas, bx, baselineY + 3, barWidth, refH, 2, [barR, barG, barB], isInstall ? 0.18 : 0.09);
  }

  // 6. Clean studio status pill divider dots near bottom
  for (let i = 0; i < 3; i++) {
    const dotX = Math.floor(width / 2) - 12 + i * 12;
    const alpha = i === 0 ? 0.85 : 0.3;
    drawRoundedRect(canvas, dotX - 2, 294, 4, 4, 2, secondaryAccent, alpha);
  }

  // 7. Crisp 1px right-edge border separating dark sidebar from white wizard content pane
  for (let y = 0; y < height; y++) {
    blendPixel(canvas, width - 1, y, 30, 41, 59, 0.9);
  }

  return encodeRgbToBmp24(canvas);
}

/**
 * Generates the 150x57 header BMP for MUI_HEADERIMAGE_RIGHT on wizard interior pages.
 * Uses a seamless crisp #FFFFFF background matching the native Windows NSIS header bar,
 * paired with a subtle studio waveform motif and framed dark-obsidian TRGVC app badge.
 */
function buildNsisHeaderBmp(decodedIcon) {
  const width = 150;
  const height = 57;
  const canvas = createCanvasRgb(width, height, 255, 255, 255);

  // Subtle decorative studio bars on the left of the badge (blending softly from white)
  const miniBars = [8, 15, 22, 14, 26, 18, 10];
  const barW = 3;
  const barGap = 3;
  const startX = 44;
  const centerY = Math.floor(height / 2);

  for (let i = 0; i < miniBars.length; i++) {
    const h = miniBars[i];
    const bx = startX + i * (barW + barGap);
    const t = i / (miniBars.length - 1);
    const r = 79 * (1 - t) + 14 * t;
    const g = 70 * (1 - t) + 165 * t;
    const b = 229 * (1 - t) + 233 * t;
    drawRoundedRect(canvas, bx, centerY - Math.floor(h / 2), barW, h, 1.5, [r, g, b], 0.38 + t * 0.32);
  }

  // Dark obsidian rounded app badge on the right side
  const tileSize = 42;
  const tileX = width - tileSize - 10;
  const tileY = Math.floor((height - tileSize) / 2);
  drawRoundedRect(canvas, tileX, tileY, tileSize, tileSize, 10, [11, 15, 26], 1, [99, 102, 241], 0.55);

  const iconSize = 32;
  const resizedIcon = resizeRgbaAreaAverage(decodedIcon, iconSize);
  compositeRgba(
    canvas,
    resizedIcon,
    tileX + Math.floor((tileSize - iconSize) / 2),
    tileY + Math.floor((tileSize - iconSize) / 2),
    1,
    6
  );

  return encodeRgbToBmp24(canvas);
}

function encodeMultiSizeIcns(decodedIcon) {
  // Apple ICNS PNG-backed icon types (macOS 10.7+ / Apple Silicon / Retina)
  const specs = [
    { type: 'ic09', size: 512 },
    { type: 'ic08', size: 256 },
    { type: 'ic07', size: 128 },
    { type: 'icp5', size: 32 },
    { type: 'icp4', size: 16 },
  ];
  const chunks = specs.map(({ type, size }) => {
    const img = size === decodedIcon.width && size === decodedIcon.height
      ? decodedIcon
      : resizeRgbaAreaAverage(decodedIcon, size);
    const png = encodeRgbaToPng(img);
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, 'ascii');
    header.writeUInt32BE(8 + png.length, 4);
    return Buffer.concat([header, png]);
  });
  const totalLen = 8 + chunks.reduce((sum, c) => sum + c.length, 0);
  const fileHeader = Buffer.alloc(8);
  fileHeader.write('icns', 0, 4, 'ascii');
  fileHeader.writeUInt32BE(totalLen, 4);
  return Buffer.concat([fileHeader, ...chunks]);
}

function main() {
  if (!fs.existsSync(SOURCE_PNG)) {
    throw new Error(`Missing source PNG icon: ${SOURCE_PNG}`);
  }

  const sourcePngBuf = fs.readFileSync(SOURCE_PNG);
  const decoded = decodePngToRgba(sourcePngBuf);
  const sizes = [256, 128, 64, 48, 32, 16];
  const entries = sizes.map((size) => ({
    size,
    png: encodeRgbaToPng(resizeRgbaAreaAverage(decoded, size)),
  }));

  const icoBuffer = encodeMultiSizeIco(entries);
  const icnsBuffer = encodeMultiSizeIcns(decoded);
  const sidebarBmp = buildNsisSidebarBmp(decoded, 'install');
  const uninstallerSidebarBmp = buildNsisSidebarBmp(decoded, 'uninstall');
  const headerBmp = buildNsisHeaderBmp(decoded);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_ICO, icoBuffer);
  fs.writeFileSync(OUT_ICNS, icnsBuffer);
  fs.writeFileSync(OUT_LINUX_PNG, sourcePngBuf);
  fs.writeFileSync(OUT_INSTALLER_SIDEBAR, sidebarBmp);
  fs.writeFileSync(OUT_UNINSTALLER_SIDEBAR, uninstallerSidebarBmp);
  fs.writeFileSync(OUT_INSTALLER_HEADER, headerBmp);

  console.log(
    `[win-icon] Generated ${path.relative(ROOT_DIR, OUT_ICO)} (${(icoBuffer.length / 1024).toFixed(1)} KB), ${path.relative(ROOT_DIR, OUT_ICNS)} (${(icnsBuffer.length / 1024).toFixed(1)} KB), ${path.relative(ROOT_DIR, OUT_LINUX_PNG)} (${(sourcePngBuf.length / 1024).toFixed(1)} KB)`
  );
  console.log(
    `[win-icon] Generated NSIS artwork: installerSidebar.bmp (${(sidebarBmp.length / 1024).toFixed(1)} KB), uninstallerSidebar.bmp (${(uninstallerSidebarBmp.length / 1024).toFixed(1)} KB), installerHeader.bmp (${(headerBmp.length / 1024).toFixed(1)} KB)`
  );
}

main();
