import type { AudioMetrics, LyricCue, PalettePreset, VisualizerConfig } from '../types';
import { formatFrequencyHz } from './audioEffects';
import { computeBackgroundDrawRect, computeBeatBackgroundAlpha } from './backgroundImage';
import {
  clampPulseIntensity,
  computeBeatPulseVisuals,
  computeStrobeFlashVisuals,
  type BeatPulseVisuals,
} from './beatPulseEffect';
import { computeSpectrumFloor, hzToLogPosition } from './frequencyFloor';
import { getLyricRenderTransitions } from './lyrics';
import {
  normalizeVisualizerChanges,
  resolveActiveVisualizerTemplate,
} from './visualizerChanges';
import { normalizeVisualizerOffset } from './visualizerPosition';
import { resolveLyricAnchorCoords } from './lyricPosition';
import { computeLyricShadowParams, normalizeLyricTextAppearance } from './lyricTextAppearance';

export type RenderBackgroundImage = HTMLImageElement | ImageBitmap;

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  frequencyData: Uint8Array;
  timeDomainData: Uint8Array;
  metrics: AudioMetrics;
  config: VisualizerConfig;
  palette: PalettePreset;
  peakCaps: Float32Array;
  sampleRate?: number;
  backgroundImage?: RenderBackgroundImage | null;
}

function getBackgroundImageDimensions(
  image: RenderBackgroundImage | null | undefined
): { width: number; height: number } | null {
  if (!image) return null;
  if ('naturalWidth' in image) {
    if (!image.complete || image.naturalWidth <= 0 || image.naturalHeight <= 0) return null;
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  if (image.width > 0 && image.height > 0) {
    return { width: image.width, height: image.height };
  }
  return null;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export function renderVisualizerFrame(params: RenderFrameParams): void {
  const {
    ctx,
    width,
    height,
    currentTime,
    isPlaying,
    frequencyData,
    timeDomainData,
    metrics,
    config,
    palette,
    peakCaps,
    sampleRate = 48000,
    backgroundImage = null,
  } = params;

  const minDim = Math.min(width, height);
  const offset = normalizeVisualizerOffset(config.visualizerOffset);
  const offsetPxX = offset.x * width;
  const offsetPxY = offset.y * height;
  const cx = width / 2;
  const cy = config.lyricPosition === 'top' ? height * 0.54 : height * 0.47;
  const visCx = cx + offsetPxX;
  const visCy = cy + offsetPxY;

  // 1. Background Canvas + Optional Uploaded Picture + Subtle Beat-Reactive Ambient Glow
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  const pulseIntensity = clampPulseIntensity(config.pulseIntensity);
  const bgDims = getBackgroundImageDimensions(backgroundImage);
  const hasLoadedImage = Boolean(bgDims);

  if (hasLoadedImage && backgroundImage && bgDims) {
    const { opacity, blurPx, fit } = config.backgroundImage;
    const drawRect = computeBackgroundDrawRect(
      bgDims.width,
      bgDims.height,
      width,
      height,
      fit
    );

    if (drawRect.dw > 0 && drawRect.dh > 0) {
      ctx.save();
      ctx.globalAlpha = computeBeatBackgroundAlpha(opacity, metrics, pulseIntensity);
      const scaledBlur = blurPx > 0 ? blurPx * (minDim / 720) : 0;
      if (scaledBlur > 0) {
        ctx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
      }
      // Expand cover draw slightly when blurred so edge pixels don't bleed inward
      const bleed = fit === 'cover' && scaledBlur > 0 ? scaledBlur * 2 : 0;
      ctx.drawImage(
        backgroundImage,
        drawRect.sx,
        drawRect.sy,
        drawRect.sw,
        drawRect.sh,
        drawRect.dx - bleed,
        drawRect.dy - bleed,
        drawRect.dw + bleed * 2,
        drawRect.dh + bleed * 2
      );
      ctx.restore();

      // Measured contrast scrim so visualizer templates & lyrics stay legible over photos
      const scrim = ctx.createRadialGradient(cx, cy, minDim * 0.1, cx, cy, Math.max(width, height) * 0.72);
      scrim.addColorStop(0, hexToRgba(palette.background, 0.22));
      scrim.addColorStop(1, hexToRgba(palette.background, 0.58));
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);
    }
  }
  const glowRadius = minDim * (0.48 + metrics.bass * 0.16 + metrics.beatPulse * 0.08 * pulseIntensity);
  const bgGrad = ctx.createRadialGradient(visCx, visCy, minDim * 0.04, visCx, visCy, glowRadius);
  bgGrad.addColorStop(
    0,
    hexToRgba(palette.primary, (hasLoadedImage ? 0.18 : 0.14) + metrics.beatPulse * 0.14 * pulseIntensity)
  );
  bgGrad.addColorStop(0.55, hexToRgba(palette.surface, hasLoadedImage ? 0.1 : 0.25));
  bgGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle studio grid hairline for depth
  ctx.strokeStyle = hasLoadedImage ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  const gridStep = Math.round(minDim / 10);
  ctx.beginPath();
  for (let x = gridStep; x < width; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = gridStep; y < height; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Gentle idle animation fallback when paused so templates remain visually expressive
  const idleWave = isPlaying ? 0 : 0.18 + Math.sin(currentTime * 1.4 + performance.now() * 0.002) * 0.06;

  // Beat pulse computed directly from AudioMetrics (isBeat / beatPulse) & Pulse Intensity
  const beatPulseVisuals = computeBeatPulseVisuals(metrics, pulseIntensity);
  if (beatPulseVisuals.active) {
    drawBeatPulseBloom(ctx, width, height, visCx, visCy, minDim, beatPulseVisuals, palette);
  }

  const visChanges = normalizeVisualizerChanges(config.visualizerChanges);
  const activeTemplate = resolveActiveVisualizerTemplate(
    config.template,
    visChanges.autoChangeMode,
    currentTime,
    config.bpmOverride ?? metrics.estimatedBpm,
    config.beatPhaseOffsetMs
  );

  // 2. Render Audio Visualizer Template (with auto-switch, offset, scale, rotation & opacity)
  ctx.save();
  ctx.globalAlpha = visChanges.opacity;
  ctx.translate(visCx, visCy);
  if (visChanges.rotationDeg !== 0) {
    ctx.rotate((visChanges.rotationDeg * Math.PI) / 180);
  }
  if (visChanges.scale !== 1) {
    ctx.scale(visChanges.scale, visChanges.scale);
  }
  ctx.translate(-cx, -cy);
  switch (activeTemplate) {
    case 'radial-pulse':
      drawRadialPulse(ctx, cx, cy, minDim, frequencyData, metrics, palette, idleWave);
      break;
    case 'spectrum-bars':
      drawSpectrumBars(ctx, width, height, minDim, frequencyData, metrics, palette, peakCaps, idleWave);
      break;
    case 'waveform-horizon':
      drawWaveformHorizon(ctx, width, height, cy, minDim, frequencyData, timeDomainData, metrics, palette, idleWave);
      break;
    case 'kinetic-vinyl':
      drawKineticVinyl(ctx, cx, cy, minDim, currentTime, frequencyData, metrics, config, palette, idleWave);
      break;
    case 'neon-wave':
      drawNeonWave(ctx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
      break;
    case 'orbit-particles':
      drawOrbitParticles(ctx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
      break;
    case 'mirror-matrix':
      drawMirrorMatrix(ctx, width, height, cy, minDim, frequencyData, metrics, palette, idleWave);
      break;
    case 'tunnel-rings':
      drawDepthTunnel(ctx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
      break;
    case 'filter-floor':
      drawFilterFloor(
        ctx,
        width,
        height,
        minDim,
        currentTime,
        frequencyData,
        sampleRate,
        metrics,
        config,
        palette,
        peakCaps,
        idleWave
      );
      break;
  }
  ctx.restore();

  if (beatPulseVisuals.active) {
    drawBeatPulseOverlay(ctx, width, height, visCx, visCy, minDim, beatPulseVisuals, palette);
  }

  // 3. Track Title & Artist Label
  if (config.showTrackMeta && (config.trackTitle || config.artistName)) {
    const pad = Math.round(minDim * 0.05);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleSize = Math.max(14, Math.round(minDim * 0.026));
    const artistSize = Math.max(11, Math.round(minDim * 0.018));

    if (hasLoadedImage) {
      ctx.shadowColor = hexToRgba(palette.background, 0.85);
      ctx.shadowBlur = Math.round(minDim * 0.014);
    }

    ctx.font = `600 ${titleSize}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = hexToRgba(palette.text, 0.95);
    ctx.fillText(config.trackTitle || 'Untitled Track', pad, pad);

    if (config.artistName) {
      ctx.font = `400 ${artistSize}px "DM Sans", sans-serif`;
      ctx.fillStyle = hexToRgba(palette.text, hasLoadedImage ? 0.74 : 0.58);
      ctx.fillText(config.artistName, pad, pad + titleSize + Math.round(minDim * 0.01));
    }
    ctx.restore();
  }

  // 3b. Optional Beat-Synced Full-Opacity Strobe Flash
  const strobeVisuals = computeStrobeFlashVisuals(
    metrics,
    Boolean(config.strobeEnabled),
    config.strobeIntensity
  );
  if (strobeVisuals.active) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${strobeVisuals.alpha})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 4. Synced Lyric Overlay (passed via params inside renderLyricsOverlay)
}

export function renderLyricsOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  cues: LyricCue[],
  metrics: AudioMetrics,
  config: VisualizerConfig,
  palette: PalettePreset
): void {
  if (!config.showLyrics || cues.length === 0) return;

  const transitions = getLyricRenderTransitions(cues, currentTime).filter(
    (item) => item.opacity > 0.01
  );
  if (transitions.length === 0) return;

  const minDim = Math.min(width, height);
  const visChanges = normalizeVisualizerChanges(config.visualizerChanges);
  const effectiveTemplate = resolveActiveVisualizerTemplate(
    config.template,
    visChanges.autoChangeMode,
    currentTime,
    config.bpmOverride ?? metrics.estimatedBpm,
    config.beatPhaseOffsetMs
  );
  const { anchorX, anchorY, maxWidth } = resolveLyricAnchorCoords(
    config,
    effectiveTemplate,
    width,
    height
  );

  ctx.save();
  const prevAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textAppearance = normalizeLyricTextAppearance(config.textAppearance);
  const fontWeight = textAppearance.fontWeight;
  const shadowIntensity = textAppearance.shadowIntensity;

  const baseSize =
    config.lyricStyle === 'bold-impact'
      ? Math.max(22, Math.round(minDim * 0.056))
      : Math.max(18, Math.round(minDim * 0.044));

  const lineHeight = baseSize * 1.28;
  const slideDistancePx = Math.max(8, Math.round(baseSize * 0.42));
  const scale = minDim / 720;

  const canvasWithLetterSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  canvasWithLetterSpacing.letterSpacing = `${(textAppearance.letterSpacingPx * scale).toFixed(2)}px`;

  ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
  const wrappedItems = transitions.map((item) => ({
    item,
    lines: wrapTextLines(ctx, item.cue.text, maxWidth),
  }));
  const maxLinesCount = Math.max(1, ...wrappedItems.map((w) => w.lines.length));
  const scrimTotalH = maxLinesCount * lineHeight;
  const maxOpacity = Math.max(...transitions.map((item) => item.opacity));

  // Unified contrast scrim scaled by active transition opacity to prevent double-darkening during cross-fades
  ctx.globalAlpha = prevAlpha * maxOpacity;
  const scrimGrad = ctx.createRadialGradient(
    anchorX,
    anchorY,
    10,
    anchorX,
    anchorY,
    maxWidth * 0.68
  );
  scrimGrad.addColorStop(0, hexToRgba(palette.background, 0.78));
  scrimGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = scrimGrad;
  ctx.fillRect(
    Math.max(0, anchorX - maxWidth * 0.75),
    Math.max(0, anchorY - scrimTotalH - 24),
    Math.min(width, maxWidth * 1.5),
    scrimTotalH * 2 + 48
  );

  for (const { item, lines } of wrappedItems) {
    const itemAnchorY = anchorY + item.slideOffsetNorm * slideDistancePx;
    const totalH = lines.length * lineHeight;
    const startY = itemAnchorY - totalH / 2 + lineHeight / 2;

    ctx.globalAlpha = prevAlpha * item.opacity;

    if (config.lyricStyle === 'karaoke-glow') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const litShadow = computeLyricShadowParams(8, 0.35, shadowIntensity, scale);
      const baseShadow = computeLyricShadowParams(6, 0.85, shadowIntensity, scale);
      const words = item.cue.text.split(/\s+/).filter(Boolean);
      const totalChars = Math.max(1, words.join(' ').length);
      let consumedChars = 0;

      lines.forEach((line, lineIdx) => {
        const y = startY + lineIdx * lineHeight;
        const lineWords = line.split(/\s+/).filter(Boolean);
        const spaceW = ctx.measureText(' ').width;
        const lineWidth = ctx.measureText(line).width;
        let cursorX = anchorX - lineWidth / 2;

        ctx.textAlign = 'left';
        lineWords.forEach((word, wIdx) => {
          const wordMidChar = consumedChars + word.length * 0.5;
          const threshold = wordMidChar / totalChars;
          const isLit = item.progress >= threshold;

          if (isLit) {
            ctx.fillStyle = palette.primary;
            ctx.shadowColor =
              litShadow.blur > 0 ? hexToRgba(palette.primary, litShadow.alpha) : 'rgba(0,0,0,0)';
            ctx.shadowBlur = litShadow.blur;
          } else {
            ctx.fillStyle = hexToRgba(palette.text, 0.94);
            ctx.shadowColor =
              baseShadow.blur > 0
                ? hexToRgba(palette.background, baseShadow.alpha)
                : 'rgba(0,0,0,0)';
            ctx.shadowBlur = baseShadow.blur;
          }
          ctx.fillText(word, cursorX, y);
          const wordW = ctx.measureText(word).width;
          cursorX += wordW + (wIdx < lineWords.length - 1 ? spaceW : 0);
          consumedChars += word.length + 1;
        });
      });
      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
    } else if (config.lyricStyle === 'bold-impact') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const impactShadow = computeLyricShadowParams(6, 0.78, shadowIntensity, scale);
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.fillStyle = palette.text;
        ctx.strokeStyle = hexToRgba(palette.background, 0.9);
        ctx.lineWidth = Math.max(4, Math.round(baseSize * 0.14));
        ctx.lineJoin = 'round';
        ctx.shadowColor =
          impactShadow.blur > 0
            ? hexToRgba(palette.background, impactShadow.alpha)
            : 'rgba(0,0,0,0)';
        ctx.shadowBlur = impactShadow.blur;
        ctx.strokeText(line, anchorX, y);
        ctx.shadowBlur = 0;
        ctx.fillText(line, anchorX, y);
      });
    } else if (config.lyricStyle === 'typewriter-mono') {
      const monoSize = Math.round(baseSize * 0.84);
      ctx.font = `${fontWeight} ${monoSize}px "JetBrains Mono", monospace`;
      const fullText = item.cue.text;
      const revealCount = Math.max(
        1,
        Math.ceil(fullText.length * Math.min(1, item.progress * 1.18))
      );
      const visibleText = fullText.slice(0, revealCount);
      const showCursor = item.progress < 0.96 && item.phase !== 'exiting';
      const monoLines = wrapTextLines(ctx, visibleText + (showCursor ? '_' : ''), maxWidth);
      const monoLineH = monoSize * 1.32;
      const monoStartY = itemAnchorY - (monoLines.length * monoLineH) / 2 + monoLineH / 2;

      const monoShadow = computeLyricShadowParams(6, 0.85, shadowIntensity, scale);
      ctx.shadowColor =
        monoShadow.blur > 0 ? hexToRgba(palette.background, monoShadow.alpha) : 'rgba(0,0,0,0)';
      ctx.shadowBlur = monoShadow.blur;
      monoLines.forEach((line, idx) => {
        const y = monoStartY + idx * monoLineH;
        ctx.fillStyle = palette.text;
        ctx.fillText(line, anchorX, y);
      });
      ctx.shadowBlur = 0;
    } else if (config.lyricStyle === 'box-highlight') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const padX = 18 * scale;
      const padY = 8 * scale;
      const boxRadius = 8 * scale;
      const boxShadow = computeLyricShadowParams(8, 0.45, shadowIntensity, scale);
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        const textW = ctx.measureText(line).width;
        const boxW = textW + padX * 2;
        const boxH = baseSize + padY * 1.6;
        ctx.shadowColor =
          boxShadow.blur > 0 ? hexToRgba(palette.primary, boxShadow.alpha) : 'rgba(0,0,0,0)';
        ctx.shadowBlur = boxShadow.blur;
        ctx.fillStyle = palette.primary;
        ctx.beginPath();
        ctx.roundRect(anchorX - boxW / 2, y - boxH / 2, boxW, boxH, boxRadius);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = palette.background;
        ctx.fillText(line, anchorX, y);
      });
    } else if (config.lyricStyle === 'neon-outline') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const neonShadow = computeLyricShadowParams(8, 0.65, shadowIntensity, scale);
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.shadowColor =
          neonShadow.blur > 0 ? hexToRgba(palette.primary, neonShadow.alpha) : 'rgba(0,0,0,0)';
        ctx.shadowBlur = neonShadow.blur;
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = Math.max(2, Math.round(baseSize * 0.06));
        ctx.lineJoin = 'round';
        ctx.strokeText(line, anchorX, y);

        ctx.shadowBlur = 0;
        ctx.fillStyle = hexToRgba(palette.text, 0.94);
        ctx.fillText(line, anchorX, y);
      });
    } else {
      // editorial-fade: steady high-legibility caption without pulsing
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const editorialShadow = computeLyricShadowParams(6, 0.85, shadowIntensity, scale);
      ctx.shadowColor =
        editorialShadow.blur > 0
          ? hexToRgba(palette.background, editorialShadow.alpha)
          : 'rgba(0,0,0,0)';
      ctx.shadowBlur = editorialShadow.blur;
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.fillStyle = hexToRgba(palette.text, 0.96);
        ctx.fillText(line, anchorX, y);
      });
      ctx.shadowBlur = 0;
    }
  }

  canvasWithLetterSpacing.letterSpacing = '0px';
  ctx.globalAlpha = prevAlpha;
  ctx.restore();
}

function drawRadialPulse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  minDim: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const baseRadius = minDim * (0.16 + metrics.bass * 0.045 + metrics.beatPulse * 0.025);
  const bars = 72;

  // Outer beat shockwave ring
  if (metrics.beatPulse > 0.04) {
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius * (1.28 + (1 - metrics.beatPulse) * 0.45), 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.primary, metrics.beatPulse * 0.45);
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();
  }

  // Inner subtle core circle
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(palette.surface, 0.8);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(palette.secondary, 0.35 + metrics.beatPulse * 0.4);
  ctx.lineWidth = 1.5 * scale;
  ctx.stroke();

  // Radial spokes
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.65));
  for (let i = 0; i < bars; i++) {
    const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const binIdx = Math.floor((i / bars) * usableBins);
    const rawVal = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const val = Math.max(rawVal, idleWave * (0.5 + 0.5 * Math.sin(i * 0.4)));
    const spokeLen = minDim * 0.02 + val * minDim * (0.19 + metrics.beatPulse * 0.04);

    const x1 = cx + Math.cos(angle) * baseRadius;
    const y1 = cy + Math.sin(angle) * baseRadius;
    const x2 = cx + Math.cos(angle) * (baseRadius + spokeLen);
    const y2 = cy + Math.sin(angle) * (baseRadius + spokeLen);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = i % 2 === 0 ? palette.primary : hexToRgba(palette.secondary, 0.85);
    ctx.lineWidth = Math.max(2, minDim * 0.006);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawSpectrumBars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  minDim: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const barCount = 52;
  const areaWidth = width * 0.8;
  const startX = (width - areaWidth) / 2;
  const baselineY = height * 0.64;
  const maxBarH = height * 0.42;
  const step = areaWidth / barCount;
  const barW = Math.max(3, step * 0.62);
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.62));

  // Center baseline rule
  ctx.strokeStyle = hexToRgba(palette.text, 0.14);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(startX, baselineY + 2);
  ctx.lineTo(startX + areaWidth, baselineY + 2);
  ctx.stroke();

  for (let i = 0; i < barCount; i++) {
    // Symmetric low-in-middle or left-to-right EQ curve
    const binIdx = Math.floor((i / barCount) * usableBins);
    const rawVal = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const val = Math.min(1, Math.max(rawVal * (1 + metrics.beatPulse * 0.18), idleWave * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.25)))));
    const barH = Math.max(4, val * maxBarH);

    // Update peak cap hold
    if (i < peakCaps.length) {
      if (barH >= peakCaps[i]) {
        peakCaps[i] = barH;
      } else {
        peakCaps[i] = Math.max(barH, peakCaps[i] - maxBarH * 0.015);
      }
    }

    const x = startX + i * step + (step - barW) / 2;
    const y = baselineY - barH;

    const barGrad = ctx.createLinearGradient(x, baselineY, x, y);
    barGrad.addColorStop(0, hexToRgba(palette.primary, 0.95));
    barGrad.addColorStop(1, palette.secondary);

    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [3, 3, 1, 1]);
    ctx.fill();

    // Reflection bar beneath baseline
    ctx.fillStyle = hexToRgba(palette.primary, 0.16);
    ctx.fillRect(x, baselineY + 5, barW, barH * 0.22);

    const scale = minDim / 720;
    // Floating peak cap
    if (i < peakCaps.length && peakCaps[i] > 6) {
      const capY = baselineY - peakCaps[i] - 4 * scale;
      ctx.fillStyle = hexToRgba(palette.text, 0.78);
      ctx.fillRect(x, capY, barW, Math.max(2, 2 * scale));
    }
  }

  // Beat pulse horizon accent
  if (metrics.beatPulse > 0.05) {
    ctx.fillStyle = hexToRgba(palette.primary, metrics.beatPulse * 0.5);
    ctx.fillRect(startX, baselineY + 1, areaWidth, Math.max(2, 2 * (minDim / 720)));
  }
}

function drawWaveformHorizon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  frequencyData: Uint8Array,
  timeDomainData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const layers = [
    { ampScale: 1.0, freqShift: 1, color: palette.primary, lineWidth: 3, alpha: 0.95 },
    { ampScale: 0.7, freqShift: 2, color: palette.secondary, lineWidth: 2, alpha: 0.65 },
    { ampScale: 0.45, freqShift: 3, color: palette.text, lineWidth: 1.25, alpha: 0.35 },
  ];

  const marginX = width * 0.07;
  const spanW = width - marginX * 2;
  const maxAmp = height * (0.16 + metrics.bass * 0.12 + metrics.beatPulse * 0.05);

  layers.forEach((layer, layerIdx) => {
    ctx.beginPath();
    const samples = 96;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const x = marginX + t * spanW;
      // Window envelope so ends taper cleanly to zero
      const window = Math.sin(t * Math.PI);

      let sampleVal = 0;
      if (timeDomainData.length > 0 && idleWave === 0) {
        const tdIdx = Math.min(
          timeDomainData.length - 1,
          Math.floor(((t * layer.freqShift) % 1) * timeDomainData.length)
        );
        sampleVal = (timeDomainData[tdIdx] - 128) / 128;
      } else {
        const fIdx = Math.floor(t * Math.min(frequencyData.length, 64));
        const fBoost = frequencyData[fIdx] ? frequencyData[fIdx] / 255 : 0;
        sampleVal =
          Math.sin(t * Math.PI * (4 + layerIdx * 2) + performance.now() * 0.004 * (layerIdx + 1)) *
          (idleWave + fBoost * 0.6);
      }

      const y = cy + sampleVal * maxAmp * layer.ampScale * window;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const scale = minDim / 720;
    ctx.strokeStyle = hexToRgba(layer.color, layer.alpha);
    ctx.lineWidth = layer.lineWidth * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  });

  // Subtle rhythm dots along horizon on strong beats
  if (metrics.beatPulse > 0.15) {
    const dotCount = 9;
    for (let i = 0; i < dotCount; i++) {
      const dx = marginX + ((i + 0.5) / dotCount) * spanW;
      const r = (2 + metrics.beatPulse * 4) * (minDim / 720);
      ctx.beginPath();
      ctx.arc(dx, cy, Math.max(1.5, r), 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(palette.secondary, metrics.beatPulse * 0.7);
      ctx.fill();
    }
  }
}

function drawKineticVinyl(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  config: VisualizerConfig,
  palette: PalettePreset,
  idleWave: number
): void {
  const discRadius = minDim * (0.21 + metrics.beatPulse * 0.015);

  // Outer frequency crown teeth
  const teeth = 64;
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.55));
  for (let i = 0; i < teeth; i++) {
    const angle = (i / teeth) * Math.PI * 2 + currentTime * 0.35;
    const binIdx = Math.floor((i / teeth) * usableBins);
    const rawVal = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const val = Math.max(rawVal, idleWave * 0.65);
    const toothLen = minDim * 0.012 + val * minDim * 0.11;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (discRadius + 6), cy + Math.sin(angle) * (discRadius + 6));
    ctx.lineTo(
      cx + Math.cos(angle) * (discRadius + 6 + toothLen),
      cy + Math.sin(angle) * (discRadius + 6 + toothLen)
    );
    ctx.strokeStyle = hexToRgba(i % 4 === 0 ? palette.primary : palette.secondary, 0.85);
    ctx.lineWidth = Math.max(2, minDim * 0.005);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Rotating vinyl record
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(currentTime * 1.4);

  const scale = minDim / 720;
  // Outer vinyl body
  ctx.beginPath();
  ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#0D0F14';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(palette.text, 0.18);
  ctx.lineWidth = 2 * scale;
  ctx.stroke();

  // Concentric grooves
  for (let rFactor = 0.5; rFactor <= 0.9; rFactor += 0.1) {
    ctx.beginPath();
    ctx.arc(0, 0, discRadius * rFactor, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.stroke();
  }

  // Center label
  ctx.beginPath();
  ctx.arc(0, 0, discRadius * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = palette.primary;
  ctx.fill();

  // Label index line so rotation is clearly visible
  ctx.beginPath();
  ctx.moveTo(0, -discRadius * 0.14);
  ctx.lineTo(0, -discRadius * 0.32);
  ctx.strokeStyle = palette.background;
  ctx.lineWidth = 3 * scale;
  ctx.stroke();

  // Spindle hole
  ctx.beginPath();
  ctx.arc(0, 0, discRadius * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = palette.background;
  ctx.fill();

  ctx.restore();
  void config;
}

function traceSmoothBezierCurve(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  moveToFirst: boolean
): void {
  if (points.length < 2) return;
  if (moveToFirst) {
    ctx.moveTo(points[0].x, points[0].y);
  } else {
    ctx.lineTo(points[0].x, points[0].y);
  }

  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Neon Wave template: uses quadratic Bezier midpoint spline paths (`quadraticCurveTo`)
 * to draw a closed, mirrored frequency-envelope ribbon with glowing harmonic contour waves.
 */
function drawNeonWave(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const marginX = width * 0.06;
  const spanW = width - marginX * 2;
  const nodeCount = 34;
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.55));
  const maxAmplitude = height * (0.21 + metrics.bass * 0.08 + metrics.beatPulse * 0.05);
  const phase = currentTime * 2.2 + (idleWave > 0 ? performance.now() * 0.0025 : 0);

  const upperPoints: Array<{ x: number; y: number }> = [];
  const lowerPoints: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= nodeCount; i++) {
    const t = i / nodeCount;
    const x = marginX + t * spanW;
    // Taper amplitude smoothly to zero at both horizontal edges
    const edgeTaper = Math.pow(Math.sin(t * Math.PI), 0.75);

    // Symmetric spectrum fold: bass anchors center, mids/highs radiate outward
    const symT = Math.abs(t * 2 - 1);
    const binIdx = Math.floor(symT * usableBins);
    const rawEnergy = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const waveMod = 0.65 + 0.35 * Math.sin(t * Math.PI * 5 - phase);
    const energy = Math.max(
      rawEnergy * (1 + metrics.beatPulse * 0.25),
      idleWave * (0.55 + 0.45 * Math.sin(t * Math.PI * 4 + phase))
    );

    const offset = (minDim * 0.012 + energy * maxAmplitude * waveMod) * edgeTaper;
    upperPoints.push({ x, y: cy - offset });
    lowerPoints.push({ x, y: cy + offset });
  }

  ctx.save();

  // 1. Filled closed Bezier ribbon between mirrored upper & lower spline envelopes
  ctx.beginPath();
  traceSmoothBezierCurve(ctx, upperPoints, true);
  traceSmoothBezierCurve(ctx, [...lowerPoints].reverse(), false);
  ctx.closePath();

  const ribbonGrad = ctx.createLinearGradient(0, cy - maxAmplitude, 0, cy + maxAmplitude);
  ribbonGrad.addColorStop(0, hexToRgba(palette.primary, 0.42 + metrics.beatPulse * 0.18));
  ribbonGrad.addColorStop(0.5, hexToRgba(palette.secondary, 0.14));
  ribbonGrad.addColorStop(1, hexToRgba(palette.primary, 0.42 + metrics.beatPulse * 0.18));
  ctx.fillStyle = ribbonGrad;
  ctx.fill();

  const scale = minDim / 720;
  // 2. Luminous primary Bezier contour outlines
  ctx.shadowColor = hexToRgba(palette.primary, 0.75);
  ctx.shadowBlur = (14 + metrics.beatPulse * 12) * scale;
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = Math.max(2, minDim * 0.0045);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, upperPoints, true);
  ctx.stroke();

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, lowerPoints, true);
  ctx.stroke();

  // 3. Secondary phase-shifted Bezier harmonic echo ribbons
  const echoUpper = upperPoints.map((pt, idx) => {
    const t = idx / nodeCount;
    const edgeTaper = Math.sin(t * Math.PI);
    const ripple = Math.sin(t * Math.PI * 6 + phase * 1.4) * minDim * 0.025 * (0.4 + metrics.mid);
    return { x: pt.x, y: cy - (cy - pt.y) * 0.58 + ripple * edgeTaper };
  });
  const echoLower = lowerPoints.map((pt, idx) => {
    const t = idx / nodeCount;
    const edgeTaper = Math.sin(t * Math.PI);
    const ripple = Math.sin(t * Math.PI * 6 + phase * 1.4) * minDim * 0.025 * (0.4 + metrics.mid);
    return { x: pt.x, y: cy + (pt.y - cy) * 0.58 - ripple * edgeTaper };
  });

  ctx.shadowColor = hexToRgba(palette.secondary, 0.6);
  ctx.shadowBlur = 8 * scale;
  ctx.strokeStyle = hexToRgba(palette.secondary, 0.85);
  ctx.lineWidth = Math.max(1.5, minDim * 0.0028);

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, echoUpper, true);
  ctx.stroke();

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, echoLower, true);
  ctx.stroke();

  // 4. Crisp center spine hairline
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(marginX, cy);
  ctx.lineTo(marginX + spanW, cy);
  ctx.strokeStyle = hexToRgba(palette.text, 0.2 + metrics.beatPulse * 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

/**
 * Orbit Particles template: concentric orbiting nodes whose radius, speed,
 * and harmonic connecting chords react to bass, mid, and treble bands.
 */
function drawOrbitParticles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const ringConfigs = [
    { count: 18, baseR: minDim * 0.17, speed: 0.45, color: palette.primary },
    { count: 28, baseR: minDim * 0.29, speed: -0.28, color: palette.secondary },
  ];
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.6));
  const phase = currentTime + (idleWave > 0 ? performance.now() * 0.0007 : 0);

  ctx.save();

  ringConfigs.forEach((ring, ringIdx) => {
    const coords: Array<{ x: number; y: number; energy: number }> = [];

    for (let i = 0; i < ring.count; i++) {
      const binIdx = Math.floor(((i + ringIdx * 8) / (ring.count + 8)) * usableBins);
      const raw = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
      const energy = Math.max(
        raw * (1 + metrics.beatPulse * 0.25),
        idleWave * (0.5 + 0.5 * Math.sin(i * 0.6 + phase * 2))
      );

      const angle = (i / ring.count) * Math.PI * 2 + phase * ring.speed;
      const radialBoost = energy * minDim * (0.09 + metrics.bass * 0.04);
      const r = ring.baseR + radialBoost;

      coords.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        energy,
      });
    }

    // Chord links between neighboring nodes
    ctx.beginPath();
    for (let i = 0; i < coords.length; i++) {
      const curr = coords[i];
      const next = coords[(i + 1) % coords.length];
      ctx.moveTo(curr.x, curr.y);
      ctx.lineTo(next.x, next.y);
      if (ringIdx === 0 && i % 3 === 0) {
        const opp = coords[(i + Math.floor(coords.length / 2)) % coords.length];
        ctx.moveTo(curr.x, curr.y);
        ctx.lineTo(opp.x, opp.y);
      }
    }
    ctx.strokeStyle = hexToRgba(ring.color, 0.22 + metrics.mid * 0.25);
    ctx.lineWidth = Math.max(1, 1.4 * scale);
    ctx.stroke();

    // Glowing particle nodes
    coords.forEach((pt) => {
      const radius = (2.5 + pt.energy * 6.5 + metrics.beatPulse * 2.5) * scale;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
    });
  });

  // Core beat anchor dot
  ctx.beginPath();
  ctx.arc(cx, cy, minDim * (0.035 + metrics.beatPulse * 0.025), 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(palette.primary, 0.85);
  ctx.fill();

  ctx.restore();
}

/**
 * Mirror Matrix template: symmetric top/bottom segmented LED studio meter grid.
 */
function drawMirrorMatrix(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const cols = 36;
  const rowsPerHalf = 9;
  const areaW = width * 0.82;
  const startX = (width - areaW) / 2;
  const colStep = areaW / cols;
  const cellW = Math.max(4, colStep * 0.68);
  const cellH = Math.max(4, minDim * 0.017);
  const gapY = Math.max(2, 4 * scale);
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.58));

  ctx.save();

  // Center spine
  ctx.fillStyle = hexToRgba(palette.text, 0.22 + metrics.beatPulse * 0.35);
  ctx.fillRect(startX, cy - 1 * scale, areaW, 2 * scale);

  for (let c = 0; c < cols; c++) {
    // Symmetric low-in-center stereo layout
    const sym = Math.abs((c / (cols - 1)) * 2 - 1);
    const binIdx = Math.floor(sym * usableBins);
    const raw = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const val = Math.min(
      1,
      Math.max(
        raw * (1 + metrics.beatPulse * 0.22),
        idleWave * (0.45 + 0.55 * Math.cos(sym * Math.PI * 1.5))
      )
    );
    const activeRows = Math.max(1, Math.round(val * rowsPerHalf));
    const x = startX + c * colStep + (colStep - cellW) / 2;

    for (let r = 0; r < rowsPerHalf; r++) {
      const lit = r < activeRows;
      const isPeak = r === activeRows - 1;
      const dy = (r + 0.6) * (cellH + gapY);

      ctx.fillStyle = lit
        ? isPeak
          ? palette.secondary
          : hexToRgba(palette.primary, 0.88 - (r / rowsPerHalf) * 0.2)
        : hexToRgba(palette.surface, 0.45);

      // Upper half
      ctx.beginPath();
      ctx.roundRect(x, cy - dy - cellH, cellW, cellH, 2 * scale);
      ctx.fill();

      // Lower mirrored half
      ctx.beginPath();
      ctx.roundRect(x, cy + dy, cellW, cellH, 2 * scale);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Depth Tunnel template: concentric rotating perspective polygons zooming toward the viewer.
 */
function drawDepthTunnel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const ringCount = 9;
  const sides = 6;
  const speed = 0.55 + metrics.bass * 0.45;
  const travel = (currentTime * speed + (idleWave > 0 ? performance.now() * 0.0004 : 0)) % 1;

  ctx.save();

  for (let i = 0; i < ringCount; i++) {
    const depth = (i / ringCount + travel) % 1;
    const radius = minDim * (0.04 + Math.pow(depth, 1.75) * (0.44 + metrics.beatPulse * 0.06));
    const binIdx = Math.min(frequencyData.length - 1, Math.floor(depth * frequencyData.length * 0.4));
    const bandBoost = frequencyData[binIdx] ? (frequencyData[binIdx] / 255) * 0.08 : 0;
    const rFinal = radius * (1 + bandBoost);
    const rot = currentTime * 0.3 + depth * 0.9;
    const alpha = Math.sin(depth * Math.PI) * (0.45 + metrics.overall * 0.55);

    ctx.beginPath();
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2 + rot;
      const px = cx + Math.cos(a) * rFinal;
      const py = cy + Math.sin(a) * rFinal;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    ctx.strokeStyle = hexToRgba(i % 2 === 0 ? palette.primary : palette.secondary, alpha);
    ctx.lineWidth = (1.5 + depth * 3.2 + metrics.beatPulse * 1.5) * scale;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Filter Floor template: bottom-docked logarithmic frequency spectrum bar chart
 * shaped live by the Audio Effects High-Pass and Low-Pass filter cutoff nodes.
 */
function drawFilterFloor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  sampleRate: number,
  metrics: AudioMetrics,
  config: VisualizerConfig,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const scale = minDim / 720;
  const barCount = 64;
  const marginX = width * 0.055;
  const spanW = width - marginX * 2;
  const baselineY = height * 0.9;
  const maxBarH = height * 0.28;
  const step = spanW / barCount;
  const barW = Math.max(3 * scale, step * 0.64);
  const phase = currentTime * 2 + (idleWave > 0 ? performance.now() * 0.002 : 0);

  const layout = computeSpectrumFloor({
    barCount,
    frequencyData,
    sampleRate,
    audioEffects: config.audioEffects,
    beatPulse: metrics.beatPulse,
    idleWave,
    phase,
  });

  const hpX = marginX + layout.highPassNorm * spanW;
  const lpX = marginX + layout.lowPassNorm * spanW;
  const passW = Math.max(2, lpX - hpX);

  ctx.save();

  // 1. Subtle active passband zone backdrop spanning HPF..LPF
  const zoneGrad = ctx.createLinearGradient(0, baselineY - maxBarH, 0, baselineY);
  zoneGrad.addColorStop(0, hexToRgba(palette.primary, 0.01));
  zoneGrad.addColorStop(1, hexToRgba(palette.primary, 0.14 + metrics.beatPulse * 0.06));
  ctx.fillStyle = zoneGrad;
  ctx.fillRect(hpX, baselineY - maxBarH, passW, maxBarH);

  // 2. Bottom baseline rule
  ctx.strokeStyle = hexToRgba(palette.text, 0.18);
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(marginX, baselineY + 2 * scale);
  ctx.lineTo(marginX + spanW, baselineY + 2 * scale);
  ctx.stroke();

  // 3. Render 64 logarithmic frequency bars reacting to HPF/LPF attenuation
  layout.bars.forEach((bar, i) => {
    const barH = Math.max(4 * scale, bar.amplitude * maxBarH);
    const x = marginX + i * step + (step - barW) / 2;
    const y = baselineY - barH;

    if (i < peakCaps.length) {
      if (barH >= peakCaps[i]) {
        peakCaps[i] = barH;
      } else {
        peakCaps[i] = Math.max(barH, peakCaps[i] - maxBarH * 0.016);
      }
    }

    if (bar.inPassband) {
      const barGrad = ctx.createLinearGradient(x, baselineY, x, y);
      barGrad.addColorStop(0, hexToRgba(palette.primary, 0.94));
      barGrad.addColorStop(1, palette.secondary);
      ctx.fillStyle = barGrad;
    } else {
      ctx.fillStyle = hexToRgba(palette.text, 0.14 + bar.filterGain * 0.25);
    }

    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [3 * scale, 3 * scale, 1 * scale, 1 * scale]);
    ctx.fill();

    // Floating peak cap inside active passband
    if (bar.inPassband && i < peakCaps.length && peakCaps[i] > 8 * scale) {
      const capY = baselineY - peakCaps[i] - 4 * scale;
      ctx.fillStyle = hexToRgba(palette.text, 0.85);
      ctx.fillRect(x, capY, barW, Math.max(2, 2.2 * scale));
    }
  });

  // 4. High-Pass & Low-Pass cutoff vertical guide markers + Hz labels
  const labelFontSize = Math.max(11, Math.round(11.5 * scale));
  ctx.font = `500 ${labelFontSize}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'bottom';

  const drawCutoffMarker = (xPos: number, label: string, color: string, alignRight: boolean) => {
    ctx.save();
    ctx.setLineDash([4 * scale, 4 * scale]);
    ctx.strokeStyle = hexToRgba(color, 0.78);
    ctx.lineWidth = Math.max(1.5, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(xPos, baselineY - maxBarH - 8 * scale);
    ctx.lineTo(xPos, baselineY + 2 * scale);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = hexToRgba(color, 0.95);
    ctx.textAlign = alignRight ? 'right' : 'left';
    const textOffset = alignRight ? -6 * scale : 6 * scale;
    ctx.fillText(label, xPos + textOffset, baselineY - maxBarH - 10 * scale);
    ctx.restore();
  };

  const narrowPassband = lpX - hpX < 210 * scale;
  drawCutoffMarker(
    hpX,
    `HPF ${formatFrequencyHz(config.audioEffects.highPassHz)}`,
    palette.primary,
    narrowPassband ? hpX > marginX + spanW * 0.18 : hpX > marginX + spanW * 0.82
  );
  drawCutoffMarker(
    lpX,
    `LPF ${formatFrequencyHz(config.audioEffects.lowPassHz)}`,
    palette.secondary,
    narrowPassband ? lpX > marginX + spanW * 0.82 : lpX > marginX + spanW * 0.25
  );

  // 5. Frequency scale reference ticks along the floor
  const ticks = [
    { hz: 50, label: '50Hz' },
    { hz: 200, label: '200Hz' },
    { hz: 1000, label: '1kHz' },
    { hz: 5000, label: '5kHz' },
    { hz: 16000, label: '16kHz' },
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const tickFontSize = Math.max(10, Math.round(10 * scale));
  ctx.font = `400 ${tickFontSize}px "JetBrains Mono", monospace`;
  ctx.fillStyle = hexToRgba(palette.text, 0.42);

  ticks.forEach((tick) => {
    const tx = marginX + hzToLogPosition(tick.hz) * spanW;
    ctx.fillText(tick.label, tx, baselineY + 8 * scale);
  });

  ctx.restore();
}

function drawBeatPulseBloom(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  cy: number,
  minDim: number,
  pulse: BeatPulseVisuals,
  palette: PalettePreset
): void {
  if (pulse.flashAlpha <= 0.005) return;

  ctx.save();
  const flashGrad = ctx.createRadialGradient(
    cx,
    cy,
    minDim * 0.03,
    cx,
    cy,
    Math.max(width, height) * 0.62
  );
  flashGrad.addColorStop(0, hexToRgba(palette.primary, pulse.flashAlpha));
  flashGrad.addColorStop(0.45, hexToRgba(palette.secondary, pulse.flashAlpha * 0.35));
  flashGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = flashGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawBeatPulseOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  cy: number,
  minDim: number,
  pulse: BeatPulseVisuals,
  palette: PalettePreset
): void {
  const scale = minDim / 720;

  ctx.save();

  // 1. Expanding radial BPM shockwave ring
  if (pulse.ringAlpha > 0.01) {
    const primaryRadius = minDim * pulse.ringRadiusFactor;
    ctx.beginPath();
    ctx.arc(cx, cy, primaryRadius, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.primary, pulse.ringAlpha);
    ctx.lineWidth = Math.max(1.5, (2.2 + pulse.intensity * 2.4) * scale);
    ctx.stroke();

    // Secondary harmonic echo ring trailing just inside the shockwave
    if (pulse.ringProgress > 0.12) {
      const echoRadius = minDim * Math.max(0.11, pulse.ringRadiusFactor - 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, echoRadius, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(palette.secondary, pulse.ringAlpha * 0.48);
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.stroke();
    }
  }

  // 2. Crisp perimeter frame pulse aligned to exact beat detection
  if (pulse.borderAlpha > 0.01) {
    const borderWidth = Math.max(2, 2.5 * pulse.borderWidthScale * scale);
    const inset = borderWidth / 2;
    ctx.strokeStyle = hexToRgba(palette.primary, pulse.borderAlpha);
    ctx.lineWidth = borderWidth;
    ctx.strokeRect(inset, inset, width - borderWidth, height - borderWidth);
  }

  ctx.restore();
}
