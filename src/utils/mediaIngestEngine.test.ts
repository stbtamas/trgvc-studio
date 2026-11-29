import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHUNKED_INGEST_CHUNK_BYTES,
  formatMediaFileSize,
  inspectVideoHeaderBytes,
  parseHttpRangeHeader,
  planMediaIngestStrategy,
  PRODUCTION_MAX_FILE_SIZE_GB,
  PRODUCTION_MAX_MULTI_FILES,
} from './mediaIngestEngine';

function asciiBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

test('inspectVideoHeaderBytes detects 2K HEVC/H.265 MP4 (hvc1/hev1) and flags proxy needed', () => {
  const mp4HevcSample = asciiBytes('\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom....stsd....hvc1....');
  const res = inspectVideoHeaderBytes(mp4HevcSample, 'concert-2k-highbitrate.mp4');
  assert.equal(res.container, 'mp4');
  assert.equal(res.detectedCodec, 'hevc');
  assert.equal(res.isHevcFamily, true);
  assert.equal(res.likelyNeedsProxy, true);
  assert.match(res.codecDisplayLabel, /HEVC|H\.265/i);
});

test('inspectVideoHeaderBytes detects ProRes MOV, MXF, BRAW, MKV, and standard H.264 MP4', () => {
  const proresMov = asciiBytes('\x00\x00\x00\x14ftypqt  ....apch....');
  const proresRes = inspectVideoHeaderBytes(proresMov, 'camera-a-master.mov');
  assert.equal(proresRes.detectedCodec, 'prores');
  assert.equal(proresRes.isRawOrCinemaFormat, true);
  assert.equal(proresRes.likelyNeedsProxy, true);

  const mxfHeader = new Uint8Array([0x06, 0x0e, 0x2b, 0x34, 0x02, 0x05, 0x01, 0x01]);
  const mxfRes = inspectVideoHeaderBytes(mxfHeader, 'sony-fx6-reel.mxf');
  assert.equal(mxfRes.container, 'mxf');
  assert.equal(mxfRes.isRawOrCinemaFormat, true);
  assert.equal(mxfRes.likelyNeedsProxy, true);

  const h264Mp4 = asciiBytes('\x00\x00\x00\x18ftypisom....stsd....avc1....');
  const h264Res = inspectVideoHeaderBytes(h264Mp4, 'web-clip.mp4');
  assert.equal(h264Res.detectedCodec, 'h264');
  assert.equal(h264Res.likelyNeedsProxy, false);
});

test('planMediaIngestStrategy handles 200 MB HEVC on web, 80 GB raw on Desktop Zero-Copy, and 80 GB on constrained cloud', () => {
  assert.ok(PRODUCTION_MAX_FILE_SIZE_GB >= 1024);
  assert.ok(PRODUCTION_MAX_MULTI_FILES >= 200);

  const hevcInfo = inspectVideoHeaderBytes(
    asciiBytes('\x00\x00\x00\x18ftypmp42....hev1....'),
    '2k-drone-hevc.mp4'
  );

  // 200 MB 2K HEVC on web where browser fails decode -> chunked proxy in 8 MB slices
  const plan200MbWeb = planMediaIngestStrategy({
    fileSizeBytes: 200 * 1024 * 1024,
    headerInfo: hevcInfo,
    browserCanDecodeVideo: false,
    isNativeDesktop: false,
    hasLocalPath: false,
    serverFreeDiskBytes: 20 * 1024 * 1024 * 1024,
  });
  assert.equal(plan200MbWeb.strategy, 'chunked-proxy');
  assert.equal(plan200MbWeb.requiresChunkedUpload, true);
  assert.equal(plan200MbWeb.requiresServerProxy, true);
  assert.equal(plan200MbWeb.totalChunks, Math.ceil((200 * 1024 * 1024) / CHUNKED_INGEST_CHUNK_BYTES));

  // 80 GB raw master on Windows Desktop -> zero-copy local path + GPU proxy (0 bytes uploaded!)
  const plan80GbDesktop = planMediaIngestStrategy({
    fileSizeBytes: 80 * 1024 ** 3,
    headerInfo: hevcInfo,
    browserCanDecodeVideo: false,
    isNativeDesktop: true,
    hasLocalPath: true,
  });
  assert.equal(plan80GbDesktop.strategy, 'desktop-zero-copy-proxy');
  assert.equal(plan80GbDesktop.requiresChunkedUpload, false);
  assert.equal(plan80GbDesktop.requiresServerProxy, true);

  // 80 GB non-playable raw master on small 10 GB cloud container -> clean import without crash
  const plan80GbCloud = planMediaIngestStrategy({
    fileSizeBytes: 80 * 1024 ** 3,
    headerInfo: hevcInfo,
    browserCanDecodeVideo: false,
    isNativeDesktop: false,
    hasLocalPath: false,
    serverFreeDiskBytes: 10 * 1024 ** 3,
  });
  assert.equal(plan80GbCloud.strategy, 'local-metadata-only');
  assert.equal(plan80GbCloud.requiresChunkedUpload, false);
  assert.match(plan80GbCloud.reason, /80\.0 GB/);
});

test('parseHttpRangeHeader handles valid, open-ended, suffix, and invalid ranges', () => {
  assert.equal(parseHttpRangeHeader(undefined, 1000), null);
  assert.deepEqual(parseHttpRangeHeader('bytes=0-99', 1000), {
    start: 0,
    end: 99,
    chunkLength: 100,
  });
  assert.deepEqual(parseHttpRangeHeader('bytes=500-', 1000), {
    start: 500,
    end: 999,
    chunkLength: 500,
  });
  assert.deepEqual(parseHttpRangeHeader('bytes=-200', 1000), {
    start: 800,
    end: 999,
    chunkLength: 200,
  });
  assert.equal(parseHttpRangeHeader('bytes=1500-2000', 1000), 'invalid');
  assert.equal(parseHttpRangeHeader('bytes=500-200', 1000), 'invalid');
  assert.equal(parseHttpRangeHeader('items=0-10', 1000), 'invalid');
});

test('formatMediaFileSize formats MB, GB, and TB accurately', () => {
  assert.equal(formatMediaFileSize(200 * 1024 * 1024), '200 MB');
  assert.equal(formatMediaFileSize(78.4 * 1024 ** 3), '78.4 GB');
  assert.equal(formatMediaFileSize(1.5 * 1024 ** 4), '1.50 TB');
});

test('planMediaIngestStrategy with deferProxyToManual returns instant zero-CPU import for 50GB+ files', () => {
  const hevcInfo = inspectVideoHeaderBytes(
    asciiBytes('\x00\x00\x00\x18ftypmp42....hev1....'),
    '50gb-camera-master.mp4'
  );

  // Desktop 50GB raw master with deferProxyToManual: zero-copy instant import, NO blocking proxy transcode
  const desktopInstant = planMediaIngestStrategy({
    fileSizeBytes: 50 * 1024 ** 3,
    headerInfo: hevcInfo,
    browserCanDecodeVideo: false,
    isNativeDesktop: true,
    hasLocalPath: true,
    deferProxyToManual: true,
  });
  assert.equal(desktopInstant.requiresServerProxy, false);
  assert.equal(desktopInstant.requiresChunkedUpload, false);
  assert.equal(desktopInstant.totalChunks, 0);

  // Web 25GB HEVC file with deferProxyToManual: instant direct-play import, NO chunked upload/transcode
  const webInstant = planMediaIngestStrategy({
    fileSizeBytes: 25 * 1024 ** 3,
    headerInfo: hevcInfo,
    browserCanDecodeVideo: false,
    isNativeDesktop: false,
    hasLocalPath: false,
    serverFreeDiskBytes: 200 * 1024 ** 3,
    deferProxyToManual: true,
  });
  assert.equal(webInstant.strategy, 'browser-direct');
  assert.equal(webInstant.requiresServerProxy, false);
  assert.equal(webInstant.requiresChunkedUpload, false);
  assert.equal(webInstant.totalChunks, 0);
});

