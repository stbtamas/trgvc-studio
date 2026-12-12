import {
  computeGaussianBlurRadiusPx,
  type GaussianBlurClip,
} from './videoTimelinePro';

/**
 * Applies one or more Premiere Pro–style Gaussian Blur passes directly onto a 2D Canvas.
 * Supports:
 * - Full-frame Gaussian blur OR draggable rectangular / elliptical portion masks
 * - Invert mask (sharp center subject + blurred background)
 * - Directional blur (Horizontal & Vertical, Horizontal Only, Vertical Only)
 * - Soft mask edge feathering
 */
export function applyGaussianBlursToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  blurs: readonly GaussianBlurClip[],
  scratchSource: HTMLCanvasElement,
  scratchBlurred: HTMLCanvasElement
): void {
  if (blurs.length === 0 || w <= 0 || h <= 0) return;

  const backingW = ctx.canvas.width;
  const backingH = ctx.canvas.height;
  if (backingW <= 0 || backingH <= 0) return;

  if (scratchSource.width !== backingW || scratchSource.height !== backingH) {
    scratchSource.width = backingW;
    scratchSource.height = backingH;
  }
  if (scratchBlurred.width !== backingW || scratchBlurred.height !== backingH) {
    scratchBlurred.width = backingW;
    scratchBlurred.height = backingH;
  }

  const srcCtx = scratchSource.getContext('2d');
  const blurCtx = scratchBlurred.getContext('2d');
  if (!srcCtx || !blurCtx) return;

  for (const gb of blurs) {
    const radiusPx = computeGaussianBlurRadiusPx(gb.blurriness);
    if (radiusPx <= 0.1) continue;

    // 1) Snapshot current canvas pixels cleanly into scratchSource
    srcCtx.save();
    srcCtx.setTransform(1, 0, 0, 1, 0, 0);
    srcCtx.clearRect(0, 0, backingW, backingH);
    srcCtx.drawImage(ctx.canvas, 0, 0);
    srcCtx.restore();

    // 2) Render blurred copy into scratchBlurred (with directional stretch if horizontal/vertical only)
    blurCtx.save();
    blurCtx.setTransform(1, 0, 0, 1, 0, 0);
    blurCtx.clearRect(0, 0, backingW, backingH);
    const scaledBlur = Math.max(0.5, radiusPx * (backingW / Math.max(1, w)));
    if (gb.dimensions === 'horizontal') {
      // Compress Y slightly during blur then expand back to approximate directional horizontal blur
      blurCtx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
      blurCtx.drawImage(scratchSource, 0, 0, backingW, backingH);
      // Blend with vertical-sharp pass via thin horizontal offset copies for unmistakable horizontal smear
      blurCtx.filter = 'none';
      blurCtx.globalAlpha = 0.35;
      const shift = Math.min(28, Math.round(scaledBlur * 0.7));
      blurCtx.drawImage(scratchSource, -shift, 0);
      blurCtx.drawImage(scratchSource, shift, 0);
    } else if (gb.dimensions === 'vertical') {
      blurCtx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
      blurCtx.drawImage(scratchSource, 0, 0, backingW, backingH);
      blurCtx.filter = 'none';
      blurCtx.globalAlpha = 0.35;
      const shift = Math.min(28, Math.round(scaledBlur * 0.7));
      blurCtx.drawImage(scratchSource, 0, -shift);
      blurCtx.drawImage(scratchSource, 0, shift);
    } else {
      blurCtx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
      // Slight overdraw margin prevents dark transparent borders at canvas edges (Premiere "Repeat Edge Pixels")
      const pad = Math.min(48, Math.ceil(scaledBlur * 1.4));
      blurCtx.drawImage(
        scratchSource,
        -pad,
        -pad,
        backingW + pad * 2,
        backingH + pad * 2
      );
    }
    blurCtx.restore();

    // 3) Composite back onto main ctx according to maskShape & invertMask
    ctx.save();
    ctx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);

    if (gb.maskShape === 'full-frame') {
      ctx.drawImage(scratchBlurred, 0, 0, w, h);
    } else {
      const mx = (gb.maskXPct / 100) * w;
      const my = (gb.maskYPct / 100) * h;
      const mw = Math.max(8, (gb.maskWidthPct / 100) * w);
      const mh = Math.max(8, (gb.maskHeightPct / 100) * h);

      const traceMaskShape = () => {
        if (gb.maskShape === 'ellipse') {
          ctx.ellipse(mx + mw / 2, my + mh / 2, mw / 2, mh / 2, 0, 0, Math.PI * 2);
        } else {
          ctx.rect(mx, my, mw, mh);
        }
      };

      if (gb.invertMask) {
        // Draw blurred everywhere, then restore sharp original inside mask region
        ctx.drawImage(scratchBlurred, 0, 0, w, h);
        ctx.save();
        ctx.beginPath();
        traceMaskShape();
        ctx.clip();
        ctx.drawImage(scratchSource, 0, 0, w, h);
        ctx.restore();
      } else {
        // Keep original outside, draw blurred inside the mask region
        ctx.save();
        ctx.beginPath();
        traceMaskShape();
        ctx.clip();
        ctx.drawImage(scratchBlurred, 0, 0, w, h);
        ctx.restore();
      }

      // Optional subtle feather ring transition when feather > 0
      if (gb.maskFeatherPx > 0) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        const expand = Math.min(24, gb.maskFeatherPx * 0.45);
        if (gb.maskShape === 'ellipse') {
          ctx.ellipse(
            mx + mw / 2,
            my + mh / 2,
            mw / 2 + expand,
            mh / 2 + expand,
            0,
            0,
            Math.PI * 2
          );
        } else {
          ctx.rect(mx - expand, my - expand, mw + expand * 2, mh + expand * 2);
        }
        ctx.clip();
        ctx.drawImage(gb.invertMask ? scratchSource : scratchBlurred, 0, 0, w, h);
        ctx.restore();
      }
    }

    ctx.restore();
  }
}
