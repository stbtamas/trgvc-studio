export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
  mtime?: Date;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Normalizes archive entry names to forward-slash POSIX paths with no leading slash.
 */
export function normalizeZipEntryPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
}

export interface CreateZipOptions {
  /**
   * Byte offset prepended before the ZIP archive (e.g., a PE32+ self-extracting stub).
   * Central Directory and EOCD offsets are shifted by this value so standard ZIP readers
   * (.NET ZipArchive, Windows Explorer, Python zipfile, 7-Zip) can open the .exe directly.
   */
  baseOffset?: number;
}

/**
 * Creates a standard PKZIP archive buffer using STORED (method 0) entries
 * with valid CRC-32 checksums, UTF-8 filename flags, and central directory records.
 */
export function createZipBuffer(entries: ZipEntryInput[], options?: CreateZipOptions): Buffer {
  const baseOffset = Math.max(0, Math.floor(options?.baseOffset ?? 0));
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = baseOffset;

  for (const entry of entries) {
    const cleanName = normalizeZipEntryPath(entry.name);
    if (!cleanName) continue;

    const nameBytes = Buffer.from(cleanName, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const crc = computeCrc32(dataBuf);
    const { dosTime, dosDate } = encodeDosTimeDate(entry.mtime ?? new Date());

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.allocUnsafe(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // general purpose bit flag (bit 11 = UTF-8)
    localHeader.writeUInt16LE(0, 8); // compression method (0 = store)
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra field length

    localParts.push(localHeader, nameBytes, dataBuf);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.allocUnsafe(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // compression method (store)
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // file comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + dataBuf.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endOfCentralDir = Buffer.allocUnsafe(22);
  endOfCentralDir.writeUInt32LE(0x06054b50, 0); // EOCD signature
  endOfCentralDir.writeUInt16LE(0, 4); // disk number
  endOfCentralDir.writeUInt16LE(0, 6); // start disk
  endOfCentralDir.writeUInt16LE(centralParts.length / 2, 8); // entries on this disk
  endOfCentralDir.writeUInt16LE(centralParts.length / 2, 10); // total entries
  endOfCentralDir.writeUInt32LE(centralDirectory.length, 12); // size of central dir
  endOfCentralDir.writeUInt32LE(offset, 16); // offset of central dir
  endOfCentralDir.writeUInt16LE(0, 20); // comment length

  return Buffer.concat([...localParts, centralDirectory, endOfCentralDir]);
}
