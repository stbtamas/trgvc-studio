import React from 'react';

export type StudioModuleIconKind =
  | 'video'
  | 'motion'
  | 'photo'
  | 'audio'
  | 'export'
  | 'ai';

export interface StudioModuleIconSpec {
  kind: StudioModuleIconKind;
  label: string;
  accentHex: string;
  secondaryHex: string;
  tileBg: string;
  tileBorder: string;
}

export const STUDIO_MODULE_ICON_SPECS: Record<StudioModuleIconKind, StudioModuleIconSpec> = {
  video: {
    kind: 'video',
    label: 'Video Editor',
    accentHex: '#38bdf8',
    secondaryHex: '#93c5fd',
    tileBg: '#121b28',
    tileBorder: 'rgba(56, 189, 248, 0.36)',
  },
  motion: {
    kind: 'motion',
    label: 'Motion & Visualizer',
    accentHex: '#e879f9',
    secondaryHex: '#c4b5fd',
    tileBg: '#1e1429',
    tileBorder: 'rgba(232, 121, 249, 0.38)',
  },
  photo: {
    kind: 'photo',
    label: 'Photo Studio',
    accentHex: '#2dd4bf',
    secondaryHex: '#67e8f9',
    tileBg: '#0f2122',
    tileBorder: 'rgba(45, 212, 191, 0.38)',
  },
  audio: {
    kind: 'audio',
    label: 'Audio Studio',
    accentHex: '#4ade80',
    secondaryHex: '#86efac',
    tileBg: '#102318',
    tileBorder: 'rgba(74, 222, 128, 0.38)',
  },
  export: {
    kind: 'export',
    label: 'Export Studio',
    accentHex: '#fbbf24',
    secondaryHex: '#fdba74',
    tileBg: '#251a0e',
    tileBorder: 'rgba(251, 191, 36, 0.4)',
  },
  ai: {
    kind: 'ai',
    label: 'AI Creative Lab',
    accentHex: '#fb7185',
    secondaryHex: '#fda4af',
    tileBg: '#261319',
    tileBorder: 'rgba(251, 113, 133, 0.4)',
  },
};

interface StudioModuleIconProps {
  kind: StudioModuleIconKind;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'tile' | 'glyph';
  className?: string;
}

/**
 * Original TRGVC Studio vector icon family.
 * Replaces 2-letter Adobe CC tiles with bespoke geometric hardware-inspired emblems.
 */
export function StudioModuleIcon({
  kind,
  size = 'sm',
  variant = 'tile',
  className = '',
}: StudioModuleIconProps) {
  const spec = STUDIO_MODULE_ICON_SPECS[kind];

  const tileBoxClass =
    size === 'xs'
      ? 'w-[17px] h-[17px] rounded-[4px]'
      : size === 'sm'
        ? 'w-5 h-5 rounded-[4px]'
        : size === 'lg'
          ? 'w-7 h-7 rounded-[6px]'
          : 'w-6 h-6 rounded-[5px]';

  const svgClass =
    variant === 'glyph'
      ? size === 'xs'
        ? 'w-3 h-3'
        : size === 'sm'
          ? 'w-3.5 h-3.5'
          : size === 'lg'
            ? 'w-5 h-5'
            : 'w-4 h-4'
      : size === 'xs'
        ? 'w-[11px] h-[11px]'
        : size === 'sm'
          ? 'w-[13px] h-[13px]'
          : size === 'lg'
            ? 'w-[18px] h-[18px]'
            : 'w-[15px] h-[15px]';

  const glyph = renderModuleGlyph(kind, spec.accentHex, spec.secondaryHex, svgClass);

  if (variant === 'glyph') {
    return (
      <span
        aria-hidden="true"
        data-studio-icon={kind}
        className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      >
        {glyph}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      data-studio-icon={kind}
      className={`studio-module-icon inline-flex items-center justify-center shrink-0 select-none ${tileBoxClass} ${className}`}
      style={{
        backgroundColor: spec.tileBg,
        borderColor: spec.tileBorder,
      }}
    >
      {glyph}
    </span>
  );
}

function renderModuleGlyph(
  kind: StudioModuleIconKind,
  primary: string,
  secondary: string,
  className: string
) {
  switch (kind) {
    case 'video':
      // Precision NLE split timeline tracks + razor playhead needle
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
          <rect x="2.5" y="5.5" width="7.5" height="5" rx="1.2" fill={secondary} fillOpacity="0.92" />
          <rect x="14" y="5.5" width="7.5" height="5" rx="1.2" fill={primary} />
          <rect x="2.5" y="13.5" width="11" height="5" rx="1.2" fill={primary} fillOpacity="0.72" />
          <rect x="16.5" y="13.5" width="5" height="5" rx="1.2" fill={secondary} fillOpacity="0.55" />
          <path d="M9.5 2.5H14.5L12 5.75L9.5 2.5Z" fill="#ffffff" />
          <rect x="11.2" y="4.5" width="1.6" height="17" rx="0.8" fill="#ffffff" />
        </svg>
      );

    case 'motion':
      // Kinetic orbital prism with dual acoustic motion arcs
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
          <path
            d="M4.5 14.5C3.5 9.8 6.8 5.2 11.8 4.4"
            stroke={secondary}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M19.5 9.5C20.5 14.2 17.2 18.8 12.2 19.6"
            stroke={primary}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path d="M12 5.6L18.4 12L12 18.4L5.6 12L12 5.6Z" fill={primary} fillOpacity="0.28" stroke={primary} strokeWidth="1.7" />
          <path d="M12 8.7L15.3 12L12 15.3L8.7 12L12 8.7Z" fill="#ffffff" />
          <circle cx="18.2" cy="5.8" r="1.5" fill={secondary} />
        </svg>
      );

    case 'photo':
      // Precision 6-blade optical lens aperture + viewfinder corners
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
          <circle cx="12" cy="12" r="8.5" stroke={primary} strokeWidth="1.8" />
          <path d="M12 3.8L15.2 10.2H8.8L12 3.8Z" fill={secondary} fillOpacity="0.88" />
          <path d="M19.1 7.9L14.2 13.4L11.4 8.2L19.1 7.9Z" fill={primary} fillOpacity="0.72" />
          <path d="M19.1 16.1L12.1 14.9L15.2 10.2L19.1 16.1Z" fill={secondary} fillOpacity="0.58" />
          <path d="M12 20.2L8.8 13.8H15.2L12 20.2Z" fill={primary} fillOpacity="0.88" />
          <path d="M4.9 16.1L9.8 10.6L12.6 15.8L4.9 16.1Z" fill={secondary} fillOpacity="0.72" />
          <path d="M4.9 7.9L11.9 9.1L8.8 13.8L4.9 7.9Z" fill={primary} fillOpacity="0.58" />
          <circle cx="12" cy="12" r="2.7" fill="#0f2122" stroke="#ffffff" strokeWidth="1.4" />
        </svg>
      );

    case 'audio':
      // Symmetric studio mastering spectrum bars + center crest
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
          <rect x="3" y="9.5" width="2.4" height="5" rx="1.2" fill={secondary} fillOpacity="0.78" />
          <rect x="7" y="6.2" width="2.4" height="11.6" rx="1.2" fill={primary} />
          <rect x="10.8" y="3.2" width="2.4" height="17.6" rx="1.2" fill="#ffffff" />
          <rect x="14.6" y="6.2" width="2.4" height="11.6" rx="1.2" fill={primary} />
          <rect x="18.6" y="9.5" width="2.4" height="5" rx="1.2" fill={secondary} fillOpacity="0.78" />
        </svg>
      );

    case 'export':
      // Architectural render tray + high-velocity outbound delivery arrow
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
          <path
            d="M4.5 14.5V17.5C4.5 18.6 5.4 19.5 6.5 19.5H17.5C18.6 19.5 19.5 18.6 19.5 17.5V14.5"
            stroke={secondary}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 4.2V14.8"
            stroke="#ffffff"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M7.6 8.6L12 4.2L16.4 8.6"
            stroke={primary}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="8" y="16.2" width="8" height="1.6" rx="0.8" fill={primary} />
        </svg>
      );

    case 'ai':
      // Faceted neural star core + connected constellation nodes
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
          <path
            d="M12 3.2L14.2 9.8L20.8 12L14.2 14.2L12 20.8L9.8 14.2L3.2 12L9.8 9.8L12 3.2Z"
            fill={primary}
          />
          <path
            d="M12 7.2L13.1 10.9L16.8 12L13.1 13.1L12 16.8L10.9 13.1L7.2 12L10.9 10.9L12 7.2Z"
            fill="#ffffff"
          />
          <circle cx="5.2" cy="5.2" r="1.5" fill={secondary} />
          <circle cx="18.8" cy="18.8" r="1.5" fill={secondary} />
          <circle cx="18.8" cy="5.2" r="1.2" fill={secondary} fillOpacity="0.7" />
        </svg>
      );
  }
}
