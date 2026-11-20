import type { AspectRatioId, ExportResolutionId } from '../types';

export interface ExportResolutionSpec {
  id: ExportResolutionId;
  label: string;
  shortLabel: string;
  qualityTag: string;
  shortEdge: number;
  longEdge: number;
  videoBitsPerSecond: number;
}

export const EXPORT_CBR_BITRATES_BPS = {
  hd: 15_000_000,
  fhd: 30_000_000,
  '2k': 40_000_000,
  '4k': 50_000_000,
} as const satisfies Record<ExportResolutionId, number>;

export const EXPORT_RESOLUTIONS: ExportResolutionSpec[] = [
  {
    id: 'hd',
    label: 'HD',
    shortLabel: 'HD',
    qualityTag: '720p',
    shortEdge: 720,
    longEdge: 1280,
    videoBitsPerSecond: EXPORT_CBR_BITRATES_BPS.hd,
  },
  {
    id: 'fhd',
    label: 'Full HD',
    shortLabel: 'Full HD',
    qualityTag: '1080p / FHD',
    shortEdge: 1080,
    longEdge: 1920,
    videoBitsPerSecond: EXPORT_CBR_BITRATES_BPS.fhd,
  },
  {
    id: '2k',
    label: '2K',
    shortLabel: '2K',
    qualityTag: '1440p / QHD',
    shortEdge: 1440,
    longEdge: 2560,
    videoBitsPerSecond: EXPORT_CBR_BITRATES_BPS['2k'],
  },
  {
    id: '4k',
    label: '4K',
    shortLabel: '4K',
    qualityTag: '2160p / UHD',
    shortEdge: 2160,
    longEdge: 3840,
    videoBitsPerSecond: EXPORT_CBR_BITRATES_BPS['4k'],
  },
];

export const DEFAULT_EXPORT_RESOLUTION: ExportResolutionId = 'fhd';

export function normalizeExportResolution(value: unknown): ExportResolutionId {
  if (value === 'hd' || value === 'fhd' || value === '2k' || value === '4k') {
    return value;
  }
  return DEFAULT_EXPORT_RESOLUTION;
}

export function getExportResolutionSpec(resolution: ExportResolutionId): ExportResolutionSpec {
  return (
    EXPORT_RESOLUTIONS.find((item) => item.id === resolution) ??
    EXPORT_RESOLUTIONS[1]
  );
}

/**
 * Resolves the exact CBR target bitrate (bits/sec) from output dimensions.
 * Orientation-agnostic so vertical (9:16), square (1:1), and horizontal (16:9) videos
 * receive identical bitrates per tier:
 *   - 4K (3840x2160 / 2160x3840 / 2160x2160): 50 Mbps CBR
 *   - 2K (2560x1440 / 1440x2560 / 1440x1440): 40 Mbps CBR
 *   - Full HD (1920x1080 / 1080x1920 / 1080x1080): 30 Mbps CBR
 *   - HD (1280x720 / 720x1280 / 720x720): 15 Mbps CBR
 */
export function resolveCbrTargetBitrateBps(width: number, height: number): number {
  const safeW = Number.isFinite(width) && width > 0 ? Math.round(width) : 1920;
  const safeH = Number.isFinite(height) && height > 0 ? Math.round(height) : 1080;
  const longEdge = Math.max(safeW, safeH);
  const shortEdge = Math.min(safeW, safeH);

  if (longEdge >= 3840 || shortEdge >= 2160) {
    return EXPORT_CBR_BITRATES_BPS['4k'];
  }
  if (longEdge >= 2560 || shortEdge >= 1440) {
    return EXPORT_CBR_BITRATES_BPS['2k'];
  }
  if (longEdge >= 1920 || shortEdge >= 1080) {
    return EXPORT_CBR_BITRATES_BPS.fhd;
  }
  return EXPORT_CBR_BITRATES_BPS.hd;
}

export function formatBitrateMbps(bitsPerSecond: number): string {
  const mbps = Math.max(1, Math.round(bitsPerSecond / 1_000_000));
  return `${mbps} Mbps`;
}

export interface CanvasDimensions {
  width: number;
  height: number;
  totalPixels: number;
  megapixelsLabel: string;
  label: string;
  qualityTag: string;
  videoBitsPerSecond: number;
}

function formatMegapixels(totalPixels: number): string {
  const mp = totalPixels / 1_000_000;
  return `~${mp.toFixed(1)} MP`;
}

export function getResolutionDimensions(
  aspectRatio: AspectRatioId,
  resolution: ExportResolutionId
): CanvasDimensions {
  const spec = getExportResolutionSpec(resolution);

  let width: number;
  let height: number;

  if (aspectRatio === '9:16') {
    width = spec.shortEdge;
    height = spec.longEdge;
  } else if (aspectRatio === '1:1') {
    width = spec.shortEdge;
    height = spec.shortEdge;
  } else {
    // 16:9 horizontal widescreen
    width = spec.longEdge;
    height = spec.shortEdge;
  }

  const totalPixels = width * height;

  return {
    width,
    height,
    totalPixels,
    megapixelsLabel: formatMegapixels(totalPixels),
    label: spec.label,
    qualityTag: spec.qualityTag,
    videoBitsPerSecond: spec.videoBitsPerSecond,
  };
}


