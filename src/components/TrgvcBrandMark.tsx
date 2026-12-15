import React from 'react';

interface TrgvcBrandMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Precision vector recreation of the user's TRGVC V-Wing + T Crest emblem
 * (matching /assets/aistudio/logoback_18eb1053.png) adapted cleanly for a
 * professional DaVinci Resolve / Premiere Pro workstation UI.
 */
export function TrgvcBrandMark({
  size = 'md',
  showWordmark = true,
  subtitle,
  className = '',
}: TrgvcBrandMarkProps) {
  const iconBox =
    size === 'xs'
      ? 'w-[18px] h-[18px] rounded-md'
      : size === 'sm'
        ? 'w-6 h-6 rounded-md'
        : size === 'lg'
          ? 'w-9 h-9 rounded-[6px]'
          : 'w-7 h-7 rounded-lg';

  const svgSize =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'lg'
          ? 'w-6 h-6'
          : 'w-5 h-5';

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
      <span
        aria-hidden="true"
        className={`relative inline-flex items-center justify-center ${iconBox} bg-[var(--studio-panel)] border border-[rgba(125,175,255,0.34)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden shrink-0`}
      >
        <svg
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={svgSize}
        >
          <defs>
            <linearGradient id="trgvc-rim-grad" x1="8" y1="14" x2="92" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="52%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id="trgvc-metal-grad" x1="25" y1="14" x2="75" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#dbe4f3" />
              <stop offset="100%" stopColor="#9fb3d1" />
            </linearGradient>
          </defs>

          {/* Outer V-Wing Rim Shield */}
          <path
            d="M8 14 L50 32 L92 14 L50 92 Z"
            fill="#0b0f19"
            stroke="url(#trgvc-rim-grad)"
            strokeWidth="5.5"
            strokeLinejoin="miter"
          />

          {/* Upper T-Wing Bar */}
          <path
            d="M16 20 L50 35 L84 20 L74 39 L56 32 L56 59 L50 69 L44 59 L44 32 L26 39 Z"
            fill="url(#trgvc-metal-grad)"
          />

          {/* Left & Right Inner Wing Blades */}
          <path d="M28 45 L41 39 L41 61 L37 65 Z" fill="url(#trgvc-metal-grad)" opacity="0.9" />
          <path d="M72 45 L59 39 L59 61 L63 65 Z" fill="url(#trgvc-metal-grad)" opacity="0.9" />

          {/* Lower Spear Tip */}
          <path d="M39 70 L50 75 L61 70 L50 88 Z" fill="url(#trgvc-metal-grad)" />
        </svg>
      </span>

      {showWordmark && (
        <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap leading-none">
          <span className="font-display text-[13px] font-extrabold tracking-[0.06em] text-[var(--studio-ink)]">
            TRGVC
          </span>
          <span className="font-display text-[12.5px] font-medium tracking-[-0.01em] text-[var(--studio-ink-secondary)]">
            Studio
          </span>
          {subtitle && (
            <span className="hidden 2xl:inline text-[10.5px] font-mono text-[var(--studio-ink-muted)] pl-1">
              · {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Draws the vector TRGVC V-Wing crest + wordmark directly onto an HTML5 Canvas
 * for high-resolution Photo Studio watermarks and cover art stamps.
 */
export function drawTrgvcCrestOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sizePx: number,
  opacity = 0.85,
  withLabel = true
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));

  const scale = sizePx / 100;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle dark drop shadow for legibility on bright frames
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  // Rim gradient
  const rimGrad = ctx.createLinearGradient(8, 14, 92, 86);
  rimGrad.addColorStop(0, '#c084fc');
  rimGrad.addColorStop(0.52, '#60a5fa');
  rimGrad.addColorStop(1, '#38bdf8');

  // Shield fill + stroke
  ctx.beginPath();
  ctx.moveTo(8, 14);
  ctx.lineTo(50, 32);
  ctx.lineTo(92, 14);
  ctx.lineTo(50, 92);
  ctx.closePath();
  ctx.fillStyle = 'rgba(11, 15, 25, 0.86)';
  ctx.fill();
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const metalGrad = ctx.createLinearGradient(25, 14, 75, 90);
  metalGrad.addColorStop(0, '#ffffff');
  metalGrad.addColorStop(0.6, '#dbe4f3');
  metalGrad.addColorStop(1, '#9fb3d1');
  ctx.fillStyle = metalGrad;

  // T-Wing
  ctx.beginPath();
  ctx.moveTo(16, 20);
  ctx.lineTo(50, 35);
  ctx.lineTo(84, 20);
  ctx.lineTo(74, 39);
  ctx.lineTo(56, 32);
  ctx.lineTo(56, 59);
  ctx.lineTo(50, 69);
  ctx.lineTo(44, 59);
  ctx.lineTo(44, 32);
  ctx.lineTo(26, 39);
  ctx.closePath();
  ctx.fill();

  // Side blades
  ctx.beginPath();
  ctx.moveTo(28, 45);
  ctx.lineTo(41, 39);
  ctx.lineTo(41, 61);
  ctx.lineTo(37, 65);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(72, 45);
  ctx.lineTo(59, 39);
  ctx.lineTo(59, 61);
  ctx.lineTo(63, 65);
  ctx.closePath();
  ctx.fill();

  // Lower tip
  ctx.beginPath();
  ctx.moveTo(39, 70);
  ctx.lineTo(50, 75);
  ctx.lineTo(61, 70);
  ctx.lineTo(50, 88);
  ctx.closePath();
  ctx.fill();

  if (withLabel) {
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 6;
    ctx.fillText('TRGVC', 50, 118);
  }

  ctx.restore();
}
