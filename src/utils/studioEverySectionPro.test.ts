import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_STYLE_MODIFIERS,
  applyTitleCaseToAlbumTracks,
  buildChapterTimestampList,
  computeMasteringDiagnostics,
  enhanceStudioPrompt,
  evaluateExportCompliance,
  EXPORT_DELIVERY_SPEC_PROFILES,
  findAndReplaceInAlbumTitles,
  generateAutoChapterMarkers,
  PHOTO_DELIVERY_SIZE_PRESETS,
  PHOTO_SPLIT_TONE_PRESETS,
  splitArtistAndTitleFromAlbumTracks,
  toSmartTitleCase,
} from './studioEverySectionPro';
import { DEFAULT_AUDIO_MASTER } from './audioMaster';
import {
  createTrackItemFromFile,
  DEFAULT_ALBUM_METADATA,
  type AlbumTrackItem,
} from './albumBatchEngine';

function makeTrack(id: string, title: string, artist = 'Elena Vance'): AlbumTrackItem {
  const file = new File([new Uint8Array(16)], `${id}.wav`, { type: 'audio/wav' });
  const base = createTrackItemFromFile(file, 0, 4, DEFAULT_ALBUM_METADATA, 'blob:test');
  return {
    ...base,
    id,
    durationSec: 180,
    trimEndSec: 180,
    metadata: {
      ...base.metadata,
      title,
      artist,
      album: 'Midnight Sessions',
      albumArtist: artist,
    },
  };
}

test('toSmartTitleCase formats minor words, hyphens, acronyms, and feat.', () => {
  assert.equal(
    toSmartTitleCase('echoes of the midnight city (feat. nova)'),
    'Echoes of the Midnight City (feat. Nova)'
  );
  assert.equal(toSmartTitleCase('lo-fi signals in uk vip'), 'Lo-Fi Signals in UK VIP');
  assert.equal(toSmartTitleCase('  the end of it all  '), 'The End of It All');
});

test('applyTitleCaseToAlbumTracks updates only changed tracks', () => {
  const tracks = [
    makeTrack('t1', 'echoes of dawn'),
    makeTrack('t2', 'Already Formatted Title'),
  ];
  const res = applyTitleCaseToAlbumTracks(tracks);
  assert.equal(res.updatedCount, 1);
  assert.equal(res.tracks[0].metadata.title, 'Echoes of Dawn');
  assert.equal(res.tracks[1].metadata.title, 'Already Formatted Title');
});

test('findAndReplaceInAlbumTitles replaces case-insensitively and trims whitespace', () => {
  const tracks = [
    makeTrack('t1', 'Solar Drift (Demo Mix)'),
    makeTrack('t2', 'Velvet Horizon (demo mix)'),
    makeTrack('t3', 'Clean Master'),
  ];
  const res = findAndReplaceInAlbumTitles(tracks, '(Demo Mix)', '');
  assert.equal(res.updatedCount, 2);
  assert.equal(res.tracks[0].metadata.title, 'Solar Drift');
  assert.equal(res.tracks[1].metadata.title, 'Velvet Horizon');
  assert.equal(res.tracks[2].metadata.title, 'Clean Master');
});

test('splitArtistAndTitleFromAlbumTracks separates Artist - Title cleanly', () => {
  const tracks = [
    makeTrack('t1', 'Aria Solis - Nightfall Pulse', 'Unknown'),
    makeTrack('t2', 'No Dash Title', 'Elena Vance'),
  ];
  const res = splitArtistAndTitleFromAlbumTracks(tracks);
  assert.equal(res.updatedCount, 1);
  assert.equal(res.tracks[0].metadata.artist, 'Aria Solis');
  assert.equal(res.tracks[0].metadata.title, 'Nightfall Pulse');
  assert.equal(res.tracks[1].metadata.artist, 'Elena Vance');
});

test('computeMasteringDiagnostics flags clipping risk when dynamics ceiling is off with heavy boosts', () => {
  const risky = computeMasteringDiagnostics(
    {
      ...DEFAULT_AUDIO_MASTER,
      bassDb: 6,
      midDb: 3,
      trebleDb: 4,
      volumeDb: 3,
      compressor: 'off',
      normalizePeak: false,
    },
    185
  );
  assert.equal(risky.overallStatus, 'attention');
  assert.equal(risky.overallLabel, 'Headroom Warning');

  const clean = computeMasteringDiagnostics(
    {
      ...DEFAULT_AUDIO_MASTER,
      bassDb: 1.5,
      midDb: 0,
      trebleDb: 1.0,
      volumeDb: 0,
      compressor: 'broadcast',
      normalizePeak: true,
      truePeakCeilingDb: -1.0,
      loudnessTargetLufs: -14,
      stereoWidthPct: 105,
    },
    185
  );
  assert.equal(clean.overallStatus, 'optimal');
  assert.equal(clean.overallLabel, 'Release Ready');
  assert.equal(clean.items.length, 4);
});

test('Photo split-tone presets and delivery sizes contain valid recipes and dimensions', () => {
  assert.equal(PHOTO_SPLIT_TONE_PRESETS.length, 8);
  assert.ok(PHOTO_SPLIT_TONE_PRESETS.some((p) => p.id === 'teal-orange-cinema'));
  assert.ok(PHOTO_SPLIT_TONE_PRESETS.some((p) => p.id === 'neutral-color-reset'));

  assert.equal(PHOTO_DELIVERY_SIZE_PRESETS.length, 6);
  const albumCover = PHOTO_DELIVERY_SIZE_PRESETS.find((s) => s.id === 'album-cover-3000');
  assert.equal(albumCover?.width, 3000);
  assert.equal(albumCover?.height, 3000);
});

test('generateAutoChapterMarkers spaces chapters cleanly without duplicating existing markers', () => {
  const existing = [{ id: 'm1', timeSec: 30, label: 'Chorus Drop', color: '#f59e0b' }];
  const markers = generateAutoChapterMarkers(75, 30, existing);
  assert.equal(markers.length, 3);
  assert.equal(markers[0].timeSec, 0);
  assert.equal(markers[0].label, 'Chapter 01');
  assert.equal(markers[1].label, 'Chorus Drop');
  assert.equal(markers[2].timeSec, 60);

  const timestamps = buildChapterTimestampList(markers);
  assert.equal(timestamps, '00:00 Chapter 01\n00:30 Chorus Drop\n01:00 Chapter 03');
});

test('evaluateExportCompliance accurately checks video and audio specs', () => {
  assert.equal(EXPORT_DELIVERY_SPEC_PROFILES.length, 5);

  const compliant4k = evaluateExportCompliance(
    {
      isAudioOnly: false,
      resolution: '4k',
      aspectRatio: '16:9',
      fps: 60,
      audioFormat: 'wav',
    },
    'cinema-4k'
  );
  assert.equal(compliant4k.isFullyCompliant, true);
  assert.equal(compliant4k.matchCount, compliant4k.totalChecks);

  const mismatchShort = evaluateExportCompliance(
    {
      isAudioOnly: false,
      resolution: 'hd',
      aspectRatio: '16:9',
      fps: 30,
      audioFormat: 'wav',
    },
    'vertical-short'
  );
  assert.equal(mismatchShort.isFullyCompliant, false);
  assert.equal(mismatchShort.matchCount, 1); // only Mode matches

  const losslessAudio = evaluateExportCompliance(
    {
      isAudioOnly: true,
      resolution: 'fhd',
      aspectRatio: '16:9',
      fps: 60,
      audioFormat: 'flac',
    },
    'lossless-audio'
  );
  assert.equal(losslessAudio.isFullyCompliant, true);
});

test('enhanceStudioPrompt appends modifier cleanly and avoids duplication', () => {
  assert.equal(AI_STYLE_MODIFIERS.music.length, 4);
  assert.equal(AI_STYLE_MODIFIERS.image.length, 4);
  assert.equal(AI_STYLE_MODIFIERS.video.length, 4);

  const first = enhanceStudioPrompt('Dreamy synthwave track at 112 BPM', 'analog-warmth', 'music');
  assert.match(first, /Dreamy synthwave track at 112 BPM, warm analog tape saturation/);

  const second = enhanceStudioPrompt(first, 'analog-warmth', 'music');
  assert.equal(second, first);

  const fromEmpty = enhanceStudioPrompt('', 'editorial-35mm', 'image');
  assert.match(fromEmpty, /^Shot on 35mm medium format film/);
});
