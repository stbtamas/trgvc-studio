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

export const EXPORT_RESOLUTIONS: ExportResolutionSpec[] = [
  {
    id: 'hd',
    label: 'HD',
    shortLabel: 'HD',
    qualityTag: '720p',
    shortEdge: 720,
    longEdge: 1280,
    videoBitsPerSecond: 5_000_000,
  },
  {
    id: 'fhd',
    label: 'Full HD',
    shortLabel: 'Full HD',
    qualityTag: '1080p / FHD',
    shortEdge: 1080,
    longEdge: 1920,
    videoBitsPerSecond: 8_000_000,
  },
  {
    id: '2k',
    label: '2K',
    shortLabel: '2K',
    qualityTag: '1440p / QHD',
    shortEdge: 1440,
    longEdge: 2560,
    videoBitsPerSecond: 12_000_000,
  },
  {
    id: '4k',
    label: '4K',
    shortLabel: '4K',
    qualityTag: '2160p / UHD',
    shortEdge: 2160,
    longEdge: 3840,
    videoBitsPerSecond: 24_000_000,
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

