import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCrc32, createZipBuffer, normalizeZipEntryPath } from './zipBuilder';

test('computeCrc32 matches standard IEEE 802.3 CRC-32 check vector', () => {
  const bytes = Buffer.from('123456789', 'utf8');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('normalizeZipEntryPath converts backslashes and strips leading slashes', () => {
  assert.equal(normalizeZipEntryPath('\\windows\\install.ps1'), 'windows/install.ps1');
  assert.equal(normalizeZipEntryPath('/Install-SIGNAL-Windows.cmd'), 'Install-SIGNAL-Windows.cmd');
});

test('createZipBuffer writes valid local headers, central directory, and EOCD signatures', () => {
  const payloadA = Buffer.from('echo hello\r\n', 'utf8');
  const payloadB = Buffer.from('{"ok":true}', 'utf8');
  const zip = createZipBuffer([
    { name: 'windows/hello.cmd', data: payloadA, mtime: new Date('2026-01-15T12:00:00Z') },
    { name: 'config.json', data: payloadB, mtime: new Date('2026-01-15T12:00:00Z') },
  ]);

  // Starts with PK local file header signature
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // Ends with 22-byte EOCD record declaring 2 entries
  const eocdOffset = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocdOffset), 0x06054b50);
  assert.equal(zip.readUInt16LE(eocdOffset + 8), 2);
  assert.equal(zip.readUInt16LE(eocdOffset + 10), 2);
  // Contains stored entry payloads verbatim
  assert.ok(zip.includes(payloadA));
  assert.ok(zip.includes(payloadB));
});
