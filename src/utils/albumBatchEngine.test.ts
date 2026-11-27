import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAlbumMetadataToAll,
  applyMasteringToAll,
  buildAlbumAudioFilterChain,
  buildAlbumTrackFfmpegMetadataArgs,
  buildAlbumVideoFilterChain,
  buildSanitizedTrackFilename,
  computeTrimmedDurationSec,
  createDemoAlbumItems,
  DEFAULT_ALBUM_EXPORT_OPTIONS,
  DEFAULT_ALBUM_METADATA,
  detectMediaKindFromFile,
  estimateAlbumBatchExportPlan,
  generateAlbumCueSheet,
  generateAlbumM3u8,
  sanitizeFilenameSegment,
  sanitizeMetadataValue,
} from './albumBatchEngine';

describe('albumBatchEngine', () => {
  it('blocks path traversal and control characters in sanitized filenames and metadata', () => {
    const evil = '../../etc/passwd\r\n<script>:*?.mp3';
    const safeSeg = sanitizeFilenameSegment(evil);
    assert.ok(!safeSeg.includes('..'));
    assert.ok(!safeSeg.includes('/'));
    assert.ok(!safeSeg.includes('\\'));
    assert.ok(!safeSeg.includes('\r'));
    assert.ok(!safeSeg.includes('\n'));

    const safeMeta = sanitizeMetadataValue('Album\nTitle\r\x00Injected');
    assert.equal(safeMeta, 'Album Title Injected');
  });

  it('detects audio, video, and image media kinds accurately', () => {
    assert.equal(detectMediaKindFromFile('track01.flac'), 'audio');
    assert.equal(detectMediaKindFromFile('clip02.mkv'), 'video');
    assert.equal(detectMediaKindFromFile('cover_4k.webp'), 'image');
    assert.equal(detectMediaKindFromFile('blob', 'video/quicktime'), 'video');
    assert.equal(detectMediaKindFromFile('blob', 'image/png'), 'image');
  });

  it('propagates album metadata and auto-numbers tracks cleanly', () => {
    const items = createDemoAlbumItems();
    const updatedMeta = {
      ...DEFAULT_ALBUM_METADATA,
      albumTitle: 'SOLARIS 2026',
      albumArtist: 'TRGVC',
      year: '2026',
      genre: 'Cyberpunk',
    };
    const synced = applyAlbumMetadataToAll(items, updatedMeta, {
      autoNumber: true,
      overwriteArtist: true,
    });
    assert.equal(synced.length, 4);
    synced.forEach((track, idx) => {
      assert.equal(track.metadata.album, 'SOLARIS 2026');
      assert.equal(track.metadata.artist, 'TRGVC');
      assert.equal(track.metadata.trackNumber, idx + 1);
      assert.equal(track.metadata.trackTotal, 4);
    });
  });

  it('clones mastering chain from source track across album', () => {
    const items = createDemoAlbumItems();
    items[0].audioEdit.loudnessLufs = -11;
    items[0].audioEdit.bassDb = 3;
    items[0].audioEdit.compressor = true;
    const mastered = applyMasteringToAll(items, items[0], false);
    assert.ok(mastered.every((t) => t.audioEdit.loudnessLufs === -11 && t.audioEdit.bassDb === 3 && t.audioEdit.compressor));
  });

  it('computes trimmed durations with speed and builds valid FFmpeg filter & metadata args', () => {
    const items = createDemoAlbumItems();
    const track = {
      ...items[0],
      durationSec: 200,
      trimStartSec: 10,
      trimEndSec: 70,
      audioEdit: {
        ...items[0].audioEdit,
        speed: 1.5,
        bassDb: 2.5,
        fadeInSec: 1.5,
        fadeOutSec: 2,
        compressor: true,
        highPassHz: 40,
        deEsser: true,
        noiseReduction: true,
      },
      videoEdit: {
        ...items[0].videoEdit,
        width: 1920,
        height: 1080,
        fps: 60,
        colorPreset: 'cinema-teal' as const,
        sharpen: 0.5,
      },
    };

    assert.equal(computeTrimmedDurationSec(track), 40);

    const af = buildAlbumAudioFilterChain(track);
    assert.ok(af.includes('highpass=f=40'));
    assert.ok(af.includes('afftdn'));
    assert.ok(af.includes('acompressor'));
    assert.ok(af.includes('atempo=1.500'));
    assert.ok(af.includes('loudnorm=I=-14.0'));

    const vf = buildAlbumVideoFilterChain(track);
    assert.ok(vf.includes('scale=1920:1080'));
    assert.ok(vf.includes('unsharp=5:5:0.50'));
    assert.ok(vf.includes('fps=60'));

    const metaArgs = buildAlbumTrackFfmpegMetadataArgs(track);
    assert.ok(metaArgs.includes('-metadata'));
    assert.ok(metaArgs.some((a) => a.startsWith('title=')));
    assert.ok(metaArgs.some((a) => a.startsWith('album=')));

    const safeFile = buildSanitizedTrackFilename(track, '{track} - {artist} - {title}', 'flac');
    assert.ok(safeFile.startsWith('01 - TRGVC - '));
    assert.ok(safeFile.endsWith('.flac'));
  });

  it('generates valid CUE sheet, M3U8 playlist, and multi-file export estimate', () => {
    const items = createDemoAlbumItems();
    const m3u8 = generateAlbumM3u8(DEFAULT_ALBUM_METADATA, items, DEFAULT_ALBUM_EXPORT_OPTIONS);
    assert.ok(m3u8.startsWith('#EXTM3U'));
    assert.ok(m3u8.includes('#EXTINF:'));

    const cue = generateAlbumCueSheet(DEFAULT_ALBUM_METADATA, items, DEFAULT_ALBUM_EXPORT_OPTIONS);
    assert.ok(cue.includes('PERFORMER "TRGVC"'));
    assert.ok(cue.includes('TRACK 01 AUDIO'));
    assert.ok(cue.includes('ISRC USVXR2600001'));

    const est = estimateAlbumBatchExportPlan(items, DEFAULT_ALBUM_EXPORT_OPTIONS);
    assert.equal(est.selectedCount, 4);
    assert.equal(est.audioCount, 2);
    assert.equal(est.videoCount, 1);
    assert.equal(est.imageCount, 1);
    assert.ok(est.estimatedTotalMb > 0);
    assert.ok(est.estimatedWallTimeSec >= 1);
  });
});
