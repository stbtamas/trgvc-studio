import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  COLOR_GRADE_LUTS,
  SOCIAL_PLATFORM_PRESETS,
  AUDIO_EQ_SIGNATURE_PRESETS,
  mixHexColors,
  shiftPaletteHue,
  adjustPaletteSaturation,
  adjustPaletteBrightness,
  computeContrastRatio,
  ensureAccessibleTextColor,
  buildMonochromePalette,
  buildTriadicCinemaPalette,
  buildColorblindSafePalette,
  computeColorTemperatureK,
  warmOrCoolPalette,
  exportPaletteAsCssVariables,
  exportPaletteAsJson,
  parsePaletteFromJson,
  applyColorGradeLut,
  findAndReplaceInCues,
  censorExplicitLyrics,
  stripPunctuationFromCues,
  addLineBreaksEveryNWords,
  reverseCueOrder,
  shiftSelectedCues,
  quantizeCuesToSubdivision,
  distributeCuesEvenly,
  closeTinyCueGaps,
  insertLeadInGap,
  trimCuesToRange,
  cloneCueSequenceWithOffset,
  extractChorusCandidates,
  estimateWordSyllables,
  computeSyllablePacingReport,
  formatAssSubtitles,
  formatCsvLyrics,
  formatJsonLyrics,
  parseWebVtt,
  parseSrtSubtitles,
  detectLyricLanguageHeuristic,
  applySocialPlatformPreset,
  rotateVisualizerStep,
  flipVisualizerRotation,
  nudgeVisualizerOffset,
  zoomVisualizerStep,
  resetVisualizerTransform,
  cycleLyricPosition,
  cycleWaveformStyle,
  cycleMirrorMode,
  cycleLetterboxMode,
  cycleTemplateTransition,
  buildCameraRigPatch,
  buildAtmospherePatch,
  applyRandomSafePalette,
  matchLyricsToVisualizerContrast,
  applyAudioEqSignature,
  computeBpmDelayMs,
  computeBarsToSeconds,
  computeSecondsToBarsBeats,
  formatBarsBeatsTimecode,
  detectEnergyDropRegions,
  computeDynamicRangeStats,
  computeHarmonicCompatibleKeys,
  suggestTrimLoopForBars,
  snapTimeToNearestPeak,
  computeAutoGainCompensationDb,
  buildFadeInOutPatch,
  buildBeatFadePresetPatch,
  estimateTrackStructureMarkers,
  generateBarMarkers,
  generateMarkersFromLyrics,
  deduplicateMarkers,
  shiftAllMarkers,
  exportMarkersAsEdl,
  exportMarkersAsAudacityLabels,
  computeMarkerSections,
  findNearestMarker,
  mergeMarkerLists,
  buildProjectHealthChecklist,
  computeAspectDimensions,
  computeRecommendedBitrateMbps,
  estimateExportFileSizeMb,
  estimateRenderWallTimeSec,
  computeFrameCountExact,
  formatFileSizeHuman,
  computeEstimatedUploadTimeSec,
  buildFfmpegCommandPreview,
  buildSocialCaptionPack,
  validateExportReadiness,
} from './studioProSuite';
import type { LyricCue, PalettePreset, TimelineMarker } from '../types';

const SAMPLE_PALETTE: PalettePreset = {
  id: 'test-pal',
  name: 'Test Palette',
  background: '#090b10',
  surface: '#121620',
  primary: '#10b981',
  secondary: '#38bdf8',
  text: '#f8fafc',
};

const SAMPLE_CUES: LyricCue[] = [
  { id: 'c1', startTime: 1.0, endTime: 3.5, text: 'Midnight neon skyline shining bright!' },
  { id: 'c2', startTime: 3.7, endTime: 6.2, text: 'Dancing in the damn electric rain tonight.' },
  { id: 'c3', startTime: 7.0, endTime: 9.5, text: 'Midnight neon skyline shining bright!' },
];

test('Color Science: mixHexColors, hue/sat/lum shifts, harmony & colorblind palettes', () => {
  assert.equal(mixHexColors('#000000', '#ffffff', 0.5), '#808080');
  const shifted = shiftPaletteHue(SAMPLE_PALETTE, 60);
  assert.notEqual(shifted.primary, SAMPLE_PALETTE.primary);
  const sat = adjustPaletteSaturation(SAMPLE_PALETTE, 0);
  assert.equal(sat.primary.slice(1, 3), sat.primary.slice(3, 5)); // grayscale
  const bright = adjustPaletteBrightness(SAMPLE_PALETTE, 10);
  assert.ok(bright.text === '#f8fafc' || bright.text === '#09090b');

  assert.ok(computeContrastRatio('#000000', '#ffffff') >= 20.5);
  assert.equal(ensureAccessibleTextColor('#050505'), '#f8fafc');
  assert.equal(ensureAccessibleTextColor('#ffffff'), '#09090b');

  const mono = buildMonochromePalette('#f97316');
  assert.ok(mono.background.startsWith('#'));
  const tri = buildTriadicCinemaPalette('#38bdf8');
  assert.notEqual(tri.primary, tri.secondary);

  const cb = buildColorblindSafePalette('deuteranopia');
  assert.equal(cb.id, 'cb-safe-deuteranopia');
  assert.ok(computeColorTemperatureK('#38bdf8') > computeColorTemperatureK('#f97316'));

  const warm = warmOrCoolPalette(SAMPLE_PALETTE, 0.8);
  assert.notEqual(warm.primary, SAMPLE_PALETTE.primary);

  const css = exportPaletteAsCssVariables(SAMPLE_PALETTE);
  assert.match(css, /--vexora-primary: #10b981;/);
  const parsed = parsePaletteFromJson(exportPaletteAsJson(SAMPLE_PALETTE));
  assert.equal(parsed?.primary, SAMPLE_PALETTE.primary);
  assert.equal(parsePaletteFromJson('{invalid'), null);
});

test('Color Grade LUTs: all 8 LUTs apply cleanly to VisualizerConfig', () => {
  assert.equal(COLOR_GRADE_LUTS.length, 8);
  const patch = applyColorGradeLut(DEFAULT_STUDIO_CONFIG, 'lut-teal-orange');
  assert.ok(patch);
  assert.equal(patch.syncWithAlbumArt, false);
  assert.equal(patch.customPalette?.id, 'lut-teal-orange');
  assert.equal(patch.cinemaFx?.letterbox, '2.35:1');
  assert.equal(applyColorGradeLut(DEFAULT_STUDIO_CONFIG, 'nonexistent'), null);
});

test('Lyrics Pro Suite: find/replace, censor, punctuation, wrapping, timing & chorus detection', () => {
  const replaced = findAndReplaceInCues(SAMPLE_CUES, 'skyline', 'horizon');
  assert.equal(replaced.replacements, 2);
  assert.match(replaced.cues[0].text, /horizon/);

  const censored = censorExplicitLyrics(SAMPLE_CUES);
  assert.equal(censored.censoredCount, 1);
  assert.match(censored.cues[1].text, /d\*\*n/);

  const stripped = stripPunctuationFromCues(SAMPLE_CUES);
  assert.ok(!stripped[0].text.includes('!'));

  const wrapped = addLineBreaksEveryNWords(SAMPLE_CUES, 3);
  assert.ok(wrapped[0].text.includes('\n'));

  const reversed = reverseCueOrder(SAMPLE_CUES);
  assert.equal(reversed[0].text, SAMPLE_CUES[2].text);

  const shifted = shiftSelectedCues(SAMPLE_CUES, ['c1'], 2.0, 60);
  assert.equal(shifted.find((c) => c.id === 'c1')?.startTime, 3.0);

  const quantized = quantizeCuesToSubdivision(SAMPLE_CUES, 120, 2); // 0.25s grid
  assert.equal(quantized[0].startTime % 0.25, 0);

  const even = distributeCuesEvenly(SAMPLE_CUES, 0, 12);
  assert.equal(even[0].startTime, 0);
  assert.equal(even[1].startTime, 4);

  const closed = closeTinyCueGaps(SAMPLE_CUES, 0.35);
  assert.equal(closed[0].endTime, closed[1].startTime);

  const lead = insertLeadInGap(SAMPLE_CUES, 2.5);
  assert.equal(lead[0].startTime, 3.5);

  const trimmed = trimCuesToRange(SAMPLE_CUES, 2.0, 5.0);
  assert.equal(trimmed.length, 2);
  assert.equal(trimmed[0].startTime, 2.0);
  assert.equal(trimmed[1].endTime, 5.0);

  const cloned = cloneCueSequenceWithOffset(SAMPLE_CUES, 20, 60);
  assert.equal(cloned.length, 6);

  const choruses = extractChorusCandidates(SAMPLE_CUES);
  assert.equal(choruses.length, 1);
  assert.equal(choruses[0].occurrences, 2);

  assert.ok(estimateWordSyllables('beautiful') >= 3);
  const report = computeSyllablePacingReport(SAMPLE_CUES);
  assert.ok(report.totalWords > 10);
  assert.ok(report.averageCharsPerSecond > 0);
});

test('Lyrics Pro Suite: ASS, CSV, JSON export and WebVTT/SRT parsing & language detection', () => {
  const ass = formatAssSubtitles(SAMPLE_CUES, { title: 'Test Song' });
  assert.match(ass, /\[Script Info\]/);
  assert.match(ass, /Dialogue: 0,/);

  const csv = formatCsvLyrics(SAMPLE_CUES);
  assert.match(csv, /^index,start_sec,end_sec/);
  assert.equal(csv.split('\n').length, 4);

  const json = formatJsonLyrics(SAMPLE_CUES, { trackTitle: 'Neon', bpm: 124 });
  assert.match(json, /"vexora-lyrics-v1"/);

  const vttSample = `WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nFirst line\n\n00:00:04.000 --> 00:00:06.500\nSecond line`;
  const parsedVtt = parseWebVtt(vttSample);
  assert.equal(parsedVtt.length, 2);
  assert.equal(parsedVtt[0].text, 'First line');

  const srtSample = `1\n00:00:01,250 --> 00:00:03,750\nHola corazón en la noche\n`;
  const parsedSrt = parseSrtSubtitles(srtSample);
  assert.equal(parsedSrt.length, 1);
  assert.equal(parsedSrt[0].startTime, 1.25);
  assert.equal(detectLyricLanguageHeuristic(parsedSrt), 'Spanish');
});

test('Stage Framing, Social Presets, Camera Rigs & Atmosphere Macros', () => {
  assert.equal(SOCIAL_PLATFORM_PRESETS.length, 8);
  const tiktok = applySocialPlatformPreset(DEFAULT_STUDIO_CONFIG, 'tiktok-vertical');
  assert.equal(tiktok?.aspectRatio, '9:16');
  assert.equal(tiktok?.exportFps, 60);

  const rot = rotateVisualizerStep(DEFAULT_STUDIO_CONFIG, 45);
  assert.equal(rot.visualizerChanges?.rotationDeg, 45);
  const flipped = flipVisualizerRotation(DEFAULT_STUDIO_CONFIG);
  assert.equal(flipped.visualizerChanges?.rotationDeg, 180);

  const nudged = nudgeVisualizerOffset(DEFAULT_STUDIO_CONFIG, 0.1, -0.05);
  assert.equal(nudged.visualizerOffset?.x, 0.1);
  const zoomed = zoomVisualizerStep(DEFAULT_STUDIO_CONFIG, 0.25);
  assert.equal(zoomed.visualizerChanges?.scale, 1.25);
  const reset = resetVisualizerTransform(DEFAULT_STUDIO_CONFIG);
  assert.equal(reset.visualizerOffset?.x, 0);
  assert.equal(reset.visualizerChanges?.scale, 1);

  assert.equal(cycleLyricPosition(DEFAULT_STUDIO_CONFIG).lyricPosition, 'center');
  assert.equal(cycleWaveformStyle(DEFAULT_STUDIO_CONFIG).waveformStyle, 'line');
  assert.equal(cycleMirrorMode(DEFAULT_STUDIO_CONFIG).cinemaFx?.mirrorMode, 'mirror-x');
  assert.equal(cycleLetterboxMode(DEFAULT_STUDIO_CONFIG).cinemaFx?.letterbox, '1.85:1');
  assert.ok(cycleTemplateTransition(DEFAULT_STUDIO_CONFIG).templateTransition?.type);

  const clubRig = buildCameraRigPatch(DEFAULT_STUDIO_CONFIG, 'club-punch');
  assert.equal(clubRig.beatPulseOverlayEnabled, true);
  const retroAtmo = buildAtmospherePatch(DEFAULT_STUDIO_CONFIG, 'crt-retro');
  assert.equal(retroAtmo.chromaticAberrationEnabled, true);

  const randPal = applyRandomSafePalette(DEFAULT_STUDIO_CONFIG, () => 0.4);
  assert.notEqual(randPal.paletteId, DEFAULT_STUDIO_CONFIG.paletteId);

  const contrastMatch = matchLyricsToVisualizerContrast(DEFAULT_STUDIO_CONFIG, SAMPLE_PALETTE);
  assert.equal(contrastMatch.textAppearance?.fontWeight, 700);
});

test('Audio Mastering, Tempo Math, Camelot Wheel & Energy Drop Analysis', () => {
  assert.equal(AUDIO_EQ_SIGNATURE_PRESETS.length, 8);
  const eq = applyAudioEqSignature(DEFAULT_STUDIO_CONFIG, 'eq-vocal-air');
  assert.equal(eq?.audioMaster?.trebleDb, 4.0);
  assert.equal(eq?.audioEffects?.highPassHz, 65);

  assert.equal(computeBpmDelayMs(120, '1/4'), 500);
  assert.equal(computeBpmDelayMs(120, '1/8'), 250);
  assert.equal(computeBarsToSeconds(4, 120), 8);
  assert.deepEqual(computeSecondsToBarsBeats(2.0, 120), { bar: 2, beat: 1, sixteenth: 1 });
  assert.equal(formatBarsBeatsTimecode(2.5, 120), 'Bar 2.2');

  const peaks = [0.2, 0.25, 0.3, 0.85, 0.9, 0.88, 0.82, 0.3, 0.2, 0.15];
  const drops = detectEnergyDropRegions(peaks, 20, 0.75);
  assert.equal(drops.length, 1);
  assert.ok(drops[0].startSec >= 5 && drops[0].peakEnergy >= 0.85);

  const dr = computeDynamicRangeStats(peaks);
  assert.ok(dr.peakLinear >= 0.9);
  assert.notEqual(dr.classification, 'Silent');

  const camelot = computeHarmonicCompatibleKeys('8A');
  assert.deepEqual(camelot, {
    current: '8A',
    energyBoost: '9A',
    energyDrop: '7A',
    relativeMode: '8B',
  });
  assert.equal(computeHarmonicCompatibleKeys('invalid'), null);

  const loop = suggestTrimLoopForBars(10, 120, 8, 60);
  assert.deepEqual(loop, { startSec: 10, endSec: 26 });

  const snapped = snapTimeToNearestPeak(7.0, peaks, 20, 3.0);
  assert.equal(snapped, 8);

  const autoGain = computeAutoGainCompensationDb([0.46, 0.3, 0.46], 0.92);
  assert.ok(autoGain > 5.5 && autoGain < 6.5);

  const fades = buildFadeInOutPatch(DEFAULT_STUDIO_CONFIG, 2.0, 3.5);
  assert.equal(fades.audioMaster?.fadeInSec, 2.0);
  assert.equal(fades.audioMaster?.fadeOutSec, 3.5);

  const sidechain = buildBeatFadePresetPatch('sidechain-pump');
  assert.equal(sidechain.beatFade?.enabled, true);

  const structMarkers = estimateTrackStructureMarkers(peaks, 60, 120);
  assert.ok(structMarkers.length >= 2);
  assert.equal(structMarkers[0].label, 'Intro');
});

test('Timeline Markers, EDL/Audacity Export, Project Health & Export Calculators', () => {
  const barMarkers = generateBarMarkers(120, 60, 8); // every 16s
  assert.equal(barMarkers.length, 4);

  const lyricMarkers = generateMarkersFromLyrics(SAMPLE_CUES, 2);
  assert.equal(lyricMarkers.length, 2);

  const dupes: TimelineMarker[] = [
    { id: '1', timeSec: 5, label: 'A' },
    { id: '2', timeSec: 5.5, label: 'B' },
    { id: '3', timeSec: 12, label: 'C' },
  ];
  assert.equal(deduplicateMarkers(dupes, 1.5).length, 2);
  assert.equal(shiftAllMarkers(dupes, 2, 60)[0].timeSec, 7);

  const edl = exportMarkersAsEdl(barMarkers, 'VEXORA_TEST');
  assert.match(edl, /TITLE: VEXORA_TEST/);
  assert.match(edl, /FROM CLIP NAME: Bar 1/);

  const audacity = exportMarkersAsAudacityLabels(barMarkers);
  assert.match(audacity, /0\.000000\t0\.000000\tBar 1/);

  const sections = computeMarkerSections(barMarkers, 60);
  assert.equal(sections.length, 4);
  assert.equal(sections[0].durationSec, 16);

  assert.equal(findNearestMarker(barMarkers, 10, 'next')?.label, 'Bar 9');
  assert.equal(findNearestMarker(barMarkers, 20, 'prev')?.label, 'Bar 9');
  assert.equal(mergeMarkerLists(barMarkers, lyricMarkers, 1.0).length >= 4, true);

  const health = buildProjectHealthChecklist({
    hasAudio: true,
    durationSec: 180,
    cues: SAMPLE_CUES,
    markers: barMarkers,
    activePalette: SAMPLE_PALETTE,
    exportResolution: 'fhd',
    exportSafeMode: false,
  });
  assert.equal(health.length, 5);
  assert.ok(health.every((item) => item.status === 'pass'));

  assert.deepEqual(computeAspectDimensions('9:16', 'fhd'), { width: 1080, height: 1920 });
  assert.ok(computeRecommendedBitrateMbps(1920, 1080, 60, 'h264') > 10);
  const mb = estimateExportFileSizeMb(1920, 1080, 60, 180, 'h264', 320);
  assert.ok(mb > 150);
  assert.ok(estimateRenderWallTimeSec(1920, 1080, 60, 180, 'performance', true) < estimateRenderWallTimeSec(1920, 1080, 60, 180, 'eco', false));
  assert.equal(computeFrameCountExact(10, 60), 600);
  assert.equal(formatFileSizeHuman(1536), '1.50 GB');
  assert.ok(computeEstimatedUploadTimeSec(100, 25) === 32);

  const ffmpeg = buildFfmpegCommandPreview({
    width: 1920,
    height: 1080,
    fps: 60,
    codec: 'hevc',
    audioKbps: 320,
    outputFilename: 'master.mp4',
  });
  assert.match(ffmpeg, /libx265/);

  const pack = buildSocialCaptionPack({
    trackTitle: 'Neon Horizon',
    artistName: 'TRGVC',
    bpm: 124,
    musicalKey: 'A Minor',
    markers: barMarkers,
    cues: SAMPLE_CUES,
  });
  assert.match(pack.youtubeDescription, /Chapters:/);
  assert.match(pack.shortFormCaption, /TRGVC - Neon Horizon/);

  const readiness = validateExportReadiness({
    hasAudio: true,
    durationSec: 180,
    width: 3840,
    height: 2160,
    fps: 60,
  });
  assert.equal(readiness.ready, true);
  assert.ok(readiness.warnings.length >= 1);
});
