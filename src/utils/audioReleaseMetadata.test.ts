import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDdexReleaseJson,
  buildReleaseCueSheetText,
  buildReleaseMetadataCsv,
  createDefaultReleaseMetadata,
  embedRiffInfoChunksInWav,
  evaluateReleaseReadiness,
  formatIsrcCode,
  generateDraftIsrc,
  validateIsrc,
  validateUpcEan,
} from './audioReleaseMetadata';

test('ISRC formatting, validation, and draft generation', () => {
  assert.equal(formatIsrcCode('ustrg2600042'), 'US-TRG-26-00042');
  assert.equal(validateIsrc('US-TRG-26-00042').valid, true);
  assert.equal(validateIsrc('BAD-CODE').valid, false);
  assert.equal(validateIsrc('').empty, true);

  const generated = generateDraftIsrc('HU', 'TRG', 2026, 7);
  assert.equal(generated, 'HU-TRG-26-00007');
  assert.equal(validateIsrc(generated).valid, true);
});

test('UPC-A (12-digit) and EAN-13 (13-digit) GS1 check-digit validation', () => {
  // Known valid UPC-A: 036000291452
  assert.equal(validateUpcEan('036000291452').valid, true);
  assert.equal(validateUpcEan('036000291453').valid, false);
  // Known valid EAN-13: 4006381333931
  assert.equal(validateUpcEan('4006381333931').valid, true);
  assert.equal(validateUpcEan('4006381333939').valid, false);
  assert.equal(validateUpcEan('12345').valid, false);
});

test('evaluateReleaseReadiness flags missing fields and confirms distribution-ready release', () => {
  const empty = createDefaultReleaseMetadata();
  const reportEmpty = evaluateReleaseReadiness(empty, {
    hasAudio: false,
    loudnessNormalized: false,
    hasLyrics: false,
  });
  assert.equal(reportEmpty.isDistributionReady, false);

  const complete = createDefaultReleaseMetadata({
    trackTitle: 'Midnight Horizon',
    primaryArtist: 'TRGVC',
    isrc: 'HU-TRG-26-00001',
    upcEan: '036000291452',
    pLine: '℗ 2026 TRGVC Records',
    cLine: '© 2026 TRGVC Publishing',
    composer: 'Tamas Salanki',
    producer: 'TRGVC',
    coverArtDataUrl: 'data:image/png;base64,abc',
    coverArtName: 'cover.png',
    coverArtWidth: 3000,
    coverArtHeight: 3000,
  });
  const reportReady = evaluateReleaseReadiness(complete, {
    hasAudio: true,
    loudnessNormalized: true,
    loudnessTargetLufs: -14,
    hasLyrics: true,
  });
  assert.equal(reportReady.isDistributionReady, true);
  assert.equal(reportReady.readyCount, reportReady.totalCount);
});

test('DDEX JSON, Cue Sheet, and CSV exports contain release metadata fields', () => {
  const meta = createDefaultReleaseMetadata({
    trackTitle: 'Signal "Zero"',
    primaryArtist: 'TRGVC',
    isrc: 'HU-TRG-26-00099',
    recordLabel: 'TRGVC Records',
    bpm: 124,
    musicalKey: 'A Minor',
  });
  const json = JSON.parse(buildDdexReleaseJson(meta, 215));
  assert.equal(json.track.isrc, 'HU-TRG-26-00099');
  assert.equal(json.track.durationSec, 215);

  const cue = buildReleaseCueSheetText(meta, 215);
  assert.match(cue, /HU-TRG-26-00099/);
  assert.match(cue, /3:35/);

  const csv = buildReleaseMetadataCsv(meta, 215);
  assert.match(csv, /"Signal ""Zero"""/);
  assert.match(csv, /TRGVC Records/);
});

test('embedRiffInfoChunksInWav appends valid LIST/INFO chunks and updates RIFF size', () => {
  // Minimal valid 44-byte WAV header
  const wav = new Uint8Array(44);
  wav.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  new DataView(wav.buffer).setUint32(4, 36, true);
  wav.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE

  const meta = createDefaultReleaseMetadata({
    trackTitle: 'Neon Drive',
    primaryArtist: 'TRGVC',
    isrc: 'US-TRG-26-00123',
  });
  const tagged = embedRiffInfoChunksInWav(wav, meta);
  assert.ok(tagged.byteLength > 44);
  assert.equal(new DataView(tagged.buffer).getUint32(4, true), tagged.byteLength - 8);
  const text = new TextDecoder().decode(tagged.slice(44));
  assert.match(text, /LIST/);
  assert.match(text, /INFO/);
  assert.match(text, /INAM/);
  assert.match(text, /Neon Drive/);
  assert.match(text, /US-TRG-26-00123/);
});
