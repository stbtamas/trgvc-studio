import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProAudioMasteringPreset,
  applyProVideoOpticsProfile,
  applyVideoDeliveryProfile,
  AUDIO_VIDEO_PRO_CATALOG_SUMMARY,
  buildAdvancedAudioFfmpegCommand,
  buildAtempoFilterChain,
  buildAutoMasterForStandard,
  buildVideoOptimizationFfmpegFlags,
  computeBitDepthDynamicRangeDb,
  computeBitrateForTargetFileSizeMb,
  computeBpmReverbTable,
  computeCanvasFrameMemoryMb,
  computeCompressionMakeupGainDb,
  computeNyquistFrequencyHz,
  computeOptimalGopLength,
  computePitchShiftFactor,
  computeSafeZoneOverlayRect,
  computeShutterAngleBlurIntensity,
  computeSmpteTimecode,
  computeTempoStretchRatio,
  computeUpscaleSharpnessScore,
  detectSilenceAndTrimPoints,
  estimateAudioFileSizeMb,
  estimateSnrAndNoiseFloorDb,
  evaluateLoudnessCompliance,
  findPeakEnergyHookWindow,
  frequencyHzToMusicalNote,
  getCachedWindowFunction,
  LOUDNESS_STANDARDS,
  midiNoteToFrequencyHz,
  planBatchMultiPlatformExport,
  planHardwareEncodingOptimization,
  PRO_AUDIO_MASTERING_PRESETS,
  PRO_VIDEO_OPTICS_PROFILES,
  VIDEO_DELIVERY_PROFILES,
} from './audioVideoProEngine.ts';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections.ts';

describe('audioVideoProEngine', () => {
  it('provides 200+ combined Audio & Video presets, standards, and optimization engines', () => {
    assert.equal(PRO_AUDIO_MASTERING_PRESETS.length, 32);
    assert.equal(LOUDNESS_STANDARDS.length, 20);
    assert.equal(PRO_VIDEO_OPTICS_PROFILES.length, 28);
    assert.equal(VIDEO_DELIVERY_PROFILES.length, 24);
    assert.ok(AUDIO_VIDEO_PRO_CATALOG_SUMMARY.totalAudioVideoCapabilities >= 200);
  });

  it('applies Pro Audio mastering presets cleanly to VisualizerConfig', () => {
    const patch = applyProAudioMasteringPreset(DEFAULT_STUDIO_CONFIG, 'trap-808-slam');
    assert.ok(patch);
    assert.equal(patch.audioMaster?.compressor, 'club');
    assert.equal(patch.audioMaster?.loudnessTargetLufs, -10);
    assert.equal(patch.audioMaster?.monoSubHz, 120);
    assert.equal(patch.audioEffects?.highPassHz, 28);
    assert.equal(applyProAudioMasteringPreset(DEFAULT_STUDIO_CONFIG, 'nonexistent'), null);
  });

  it('evaluates loudness compliance across standards and builds Auto-Master patch', () => {
    const hotPeaks = Array.from({ length: 100 }, () => 0.98);
    const clipReport = evaluateLoudnessCompliance(hotPeaks, DEFAULT_STUDIO_CONFIG.audioMaster, 'spotify');
    assert.equal(clipReport.status, 'clip-risk');

    const autoPatch = buildAutoMasterForStandard(DEFAULT_STUDIO_CONFIG, 'ebu-r128');
    assert.ok(autoPatch?.audioMaster);
    assert.equal(autoPatch.audioMaster.normalizePeak, true);
    assert.equal(autoPatch.audioMaster.loudnessTargetLufs, -23);

    const compliantReport = evaluateLoudnessCompliance(hotPeaks, autoPatch.audioMaster, 'ebu-r128');
    assert.equal(compliantReport.status, 'compliant');
  });

  it('caches FFT window functions without redundant allocations', () => {
    const w1 = getCachedWindowFunction('hann', 1024);
    const w2 = getCachedWindowFunction('hann', 1024);
    assert.strictEqual(w1, w2);
    assert.equal(w1.length, 1024);
    assert.ok(w1[512] > 0.99);

    const bh = getCachedWindowFunction('blackman-harris', 512);
    assert.equal(bh.length, 512);
    assert.ok(bh[256] > 0.95);
  });

  it('detects leading/trailing silence and locates highest-energy social hook window', () => {
    const peaks = [
      ...Array(20).fill(0.005),
      ...Array(30).fill(0.25),
      ...Array(30).fill(0.92),
      ...Array(20).fill(0.004),
    ];
    const trim = detectSilenceAndTrimPoints(peaks, 100, 0.03);
    assert.ok(trim.startSec >= 18 && trim.startSec <= 21);
    assert.ok(trim.endSec >= 79 && trim.endSec <= 82);

    const hook = findPeakEnergyHookWindow(peaks, 100, 15);
    assert.ok(hook.startSec >= 48 && hook.startSec <= 66);
    assert.ok(hook.energyScore >= 90);
  });

  it('computes pitch/MIDI, tempo stretch, chained atempo filters, reverb table, and mastering CLI', () => {
    assert.equal(midiNoteToFrequencyHz(69, 440), 440);
    const note = frequencyHzToMusicalNote(440, 440);
    assert.equal(note.note, 'A4');
    assert.equal(note.centsOff, 0);

    assert.equal(computePitchShiftFactor(12, 0), 2);
    assert.equal(computeTempoStretchRatio(120, 150), 1.25);
    assert.equal(buildAtempoFilterChain(3.0), 'atempo=2.0,atempo=1.5000');
    assert.equal(buildAtempoFilterChain(0.35), 'atempo=0.5,atempo=0.7000');

    const reverb = computeBpmReverbTable(120);
    assert.equal(reverb.length, 5);
    assert.equal(reverb[0].totalMs, 2000);

    assert.equal(computeNyquistFrequencyHz(96000), 48000);
    assert.equal(computeBitDepthDynamicRangeDb(24), 146.2);
    assert.ok(computeCompressionMakeupGainDb(-18, 4, -2) > 5);

    const snr = estimateSnrAndNoiseFloorDb([0.01, 0.02, 0.3, 0.5, 0.85, 0.9]);
    assert.ok(snr.snrDb > 20);
    assert.ok(snr.drScore >= 3);

    assert.ok(estimateAudioFileSizeMb(180, 'wav-24', 96000) > estimateAudioFileSizeMb(180, 'mp3-320', 48000));

    const cli = buildAdvancedAudioFfmpegCommand({
      inputFile: 'in.wav',
      outputFile: 'out.wav',
      sampleRateHz: 96000,
      bitDepth: 24,
      ditherMethod: 'shibata',
      speedRatio: 1.05,
      filterChain: 'loudnorm=I=-14:TP=-1.0:LRA=11',
      title: 'Midnight Pulse',
      artist: 'TRGVC',
      bpm: 124,
    });
    assert.match(cli, /-ar 96000/);
    assert.match(cli, /-c:a pcm_s24le/);
    assert.match(cli, /dither_method=shibata/);
    assert.match(cli, /atempo=1\.0500/);
  });

  it('applies cinema optics profiles and delivery platform profiles cleanly', () => {
    const optics = applyProVideoOpticsProfile(DEFAULT_STUDIO_CONFIG, 'cyberpunk-neon');
    assert.ok(optics?.cinemaFx);
    assert.equal(optics.chromaticAberrationEnabled, true);
    assert.equal(optics.glowBloomEnabled, true);

    const delivery = applyVideoDeliveryProfile(DEFAULT_STUDIO_CONFIG, 'tiktok-hd60');
    assert.ok(delivery);
    assert.equal(delivery.aspectRatio, '9:16');
    assert.equal(delivery.exportFps, 60);
    assert.equal(delivery.lyricPosition, 'center');
  });

  it('solves target file-size bitrates, SMPTE timecode, shutter blur, safe zones, FFmpeg flags, HW advisor & batch queue', () => {
    const discord10 = computeBitrateForTargetFileSizeMb(10, 60, 128);
    assert.equal(discord10.feasible, true);
    assert.ok(discord10.videoBitrateMbps > 0.8 && discord10.videoBitrateMbps < 1.5);

    assert.equal(computeSmpteTimecode(65.5, 30, false), '00:01:05:15');
    assert.equal(computeSmpteTimecode(65.5, 30, true), '00:01:05;15');

    const shutter180 = computeShutterAngleBlurIntensity(180);
    assert.equal(shutter180.motionBlurEnabled, true);
    assert.equal(shutter180.motionBlur, 0.36);

    const safe = computeSafeZoneOverlayRect(1080, 1920, 'tiktok-ui');
    assert.ok(safe.safeWidthPx < 1080 && safe.safeHeightPx < 1920);

    const gop = computeOptimalGopLength(60, 'streaming');
    assert.equal(gop.keyintFrames, 120);

    const flags = buildVideoOptimizationFfmpegFlags({
      codec: 'hevc',
      width: 3840,
      height: 2160,
      fps: 60,
      bitrateMbps: 45,
      rateControl: 'crf',
      colorDepth: 10,
      chroma: '4:2:0',
      colorSpace: 'bt2020nc',
      deband: true,
      sharpen: true,
      fastStart: true,
      gopTarget: 'streaming',
    });
    assert.equal(flags.pixelFormat, 'yuv420p10le');
    assert.match(flags.cliFlags, /gradfun=/);
    assert.match(flags.cliFlags, /unsharp=/);
    assert.match(flags.cliFlags, /\+faststart/);
    assert.match(flags.cliFlags, /bt2020nc/);

    const hw = planHardwareEncodingOptimization({
      width: 3840,
      height: 2160,
      fps: 60,
      cpuCores: 8,
      hasWebCodecs: true,
      hasServerGpu: true,
      darkBackground: true,
      colorDepth: 10,
    });
    assert.equal(hw.thermalRisk, 'high');
    assert.ok(hw.estimatedFrameMemoryMb > 100);
    assert.ok(computeCanvasFrameMemoryMb(1920, 1080, 4, 8) > 25);

    const batch = planBatchMultiPlatformExport(60, ['yt-4k60', 'tiktok-hd60', 'discord-10mb']);
    assert.equal(batch.items.length, 3);
    assert.ok(batch.totalSizeMb > 0 && batch.totalFrames > 0);

    const upscale = computeUpscaleSharpnessScore(1024, 3840);
    assert.ok(upscale.ratio > 3);
  });
});
