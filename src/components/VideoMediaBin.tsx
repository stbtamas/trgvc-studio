import React, { useState } from 'react';
import {
  Film,
  FolderOpen,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music2,
  Plus,
  RefreshCw,
  Upload,
  Zap,
} from 'lucide-react';
import { formatMediaFileSize } from '../utils/mediaIngestEngine';
import {
  MEDIA_BIN_DRAG_MIME,
  serializeMediaBinDragPayload,
} from '../utils/videoEditorTimelineActions';

export type MediaBinKind = 'video' | 'picture' | 'audio';

export interface MediaBinAssetItem {
  id: string;
  mediaKind?: MediaBinKind;
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number;
  durationSec: number;
  width: number;
  height: number;
  codecLabel: string;
  sizeBytes?: number;
  ingestMode?: 'direct' | 'proxy' | 'desktop-zero-copy' | 'metadata-only';
  previewUrl?: string;
  /** Original uploaded File reference for imported audio/picture assets so exports include them. */
  file?: File;
  /** Optional decoded waveform peaks (0..1) for audio assets. */
  waveformPeaks?: number[];
  demoPictureStyle?: 'sunset-card' | 'studio-badge' | 'neon-frame';
}

export interface MediaBinImportProgress {
  fileName: string;
  currentFile: number;
  totalFiles: number;
  percent: number;
  stage: string;
}

export interface VideoMediaBinProps {
  assets: MediaBinAssetItem[];
  pictureAssets?: MediaBinAssetItem[];
  audioAssets?: MediaBinAssetItem[];
  isImporting: boolean;
  importProgress?: MediaBinImportProgress | null;
  onTriggerImport: () => void;
  onTriggerPictureImport?: () => void;
  onTriggerAudioImport?: () => void;
  onDropFiles: (files: FileList) => void;
  onAppendToV1: (asset: MediaBinAssetItem) => void;
  onAddToV2Overlay: (asset: MediaBinAssetItem) => void;
  onAddPictureToTrack?: (asset: MediaBinAssetItem) => void;
  onAddAudioToTrack?: (asset: MediaBinAssetItem) => void;
  onBuildProxy?: (asset: MediaBinAssetItem) => void;
  onLoadStarterMultiClip?: () => void;
  autoProxyEnabled?: boolean;
  onToggleAutoProxy?: () => void;
}

export function VideoMediaBin({
  assets,
  pictureAssets = [],
  audioAssets = [],
  isImporting,
  importProgress = null,
  onTriggerImport,
  onTriggerPictureImport,
  onTriggerAudioImport,
  onDropFiles,
  onAppendToV1,
  onAddToV2Overlay,
  onAddPictureToTrack,
  onAddAudioToTrack,
  onBuildProxy,
  autoProxyEnabled = false,
  onToggleAutoProxy,
}: VideoMediaBinProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [filterKind, setFilterKind] = useState<'all' | MediaBinKind>('all');

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  const videoList = assets;
  const picList = pictureAssets;
  const audList = audioAssets;

  const combinedList: MediaBinAssetItem[] =
    filterKind === 'video'
      ? [...videoList]
      : filterKind === 'picture'
        ? [...picList]
        : filterKind === 'audio'
          ? [...audList]
          : [...videoList, ...picList, ...audList];

  const totalUploadedCount = assets.length + pictureAssets.length + audioAssets.length;

  return (
    <aside
      data-testid="video-media-bin"
      aria-label="Project media bin"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`w-full h-full bg-[#1d1d1d] flex flex-col min-h-0 overflow-hidden transition-colors ${
        isDragOver ? 'ring-2 ring-inset ring-[#2d8ceb] bg-[#1b2736]' : ''
      }`}
    >
      {/* Project Bin Header */}
      <div className="h-8 px-2.5 border-b border-[#2f2f2f] bg-[#232323] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 h-full border-t-2 border-t-[#2d8ceb] pt-0.5 pr-2">
          <FolderOpen className="w-3.5 h-3.5 text-[#2d8ceb] shrink-0" />
          <h3 className="text-[11px] font-semibold text-[#e4e4e4] truncate">
            Project: Sequence 01
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleAutoProxy && (
            <button
              type="button"
              role="switch"
              aria-checked={autoProxyEnabled}
              data-testid="media-bin-auto-proxy-toggle"
              onClick={onToggleAutoProxy}
              title="Auto-build smooth background GPU H.264 proxies for 4K, HEVC, ProRes, or large (>250 MB) imports"
              className={`px-1.5 py-0.5 rounded-[3px] border text-[9px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                autoProxyEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                  : 'bg-[#2c2c2c] border-[#3d3d3d] text-[#9b9b9b] hover:text-white'
              }`}
            >
              <Zap className="w-2.5 h-2.5" />
              <span>Auto-Proxy</span>
            </button>
          )}
          <span className="text-[10px] font-mono tabular-nums text-[#8e8e8e]">
            {totalUploadedCount} {totalUploadedCount === 1 ? 'item' : 'items'}
          </span>
        </div>
      </div>

      {/* Multi-Media Import Controls (Video / Picture / Audio) */}
      <div className="p-2 border-b border-[#2f2f2f] bg-[#1a1a1a] space-y-1.5 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="media-bin-import-btn"
            disabled={isImporting}
            onClick={onTriggerImport}
            title="Instant zero-CPU import (supports 50GB+ & 1TB raw files without blocking transcode)"
            className="flex-1 py-1 px-2 rounded-[3px] border border-[#3a3a3a] hover:border-[#2d8ceb] bg-[#262626] hover:bg-[#233245] text-center flex items-center justify-center gap-1.5 transition-colors disabled:opacity-55"
          >
            {isImporting ? (
              <Loader2 className="w-3 h-3 animate-spin text-[#2d8ceb]" />
            ) : (
              <Upload className="w-3 h-3 text-[#2d8ceb]" />
            )}
            <span className="text-[10.5px] font-semibold text-[#e4e4e4]">
              {isImporting ? 'Indexing...' : 'Import Media'}
            </span>
          </button>
          <button
            type="button"
            data-testid="media-bin-import-picture-btn"
            onClick={onTriggerPictureImport}
            title="Import Picture / Graphic overlay"
            className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[#262626] hover:bg-violet-950/60 border border-[#3a3a3a] hover:border-violet-400/60 text-[10px] font-medium text-violet-200 transition-colors whitespace-nowrap"
          >
            <ImageIcon className="w-3 h-3 text-violet-400" />
            <span>Pic</span>
          </button>
          <button
            type="button"
            data-testid="media-bin-import-audio-btn"
            onClick={onTriggerAudioImport}
            title="Import Audio / Music stem"
            className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[#262626] hover:bg-emerald-950/60 border border-[#3a3a3a] hover:border-emerald-400/60 text-[10px] font-medium text-emerald-200 transition-colors whitespace-nowrap"
          >
            <Music2 className="w-3 h-3 text-emerald-400" />
            <span>Aud</span>
          </button>
        </div>

        {isImporting && importProgress && (
          <div
            data-testid="media-bin-import-progress"
            className="p-2 rounded-[4px] bg-[#0b1322] border border-[#31a8ff]/40 space-y-1 text-[10px]"
          >
            <div className="flex items-center justify-between gap-1 text-[#d9e7ff] font-medium">
              <span className="truncate">
                [{importProgress.currentFile}/{importProgress.totalFiles}] {importProgress.fileName}
              </span>
              <span className="font-mono tabular-nums shrink-0">{importProgress.percent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#31a8ff] transition-all duration-200"
                style={{ width: `${Math.max(5, Math.min(100, importProgress.percent))}%` }}
              />
            </div>
            <div className="text-[9.5px] text-[#8fa7cb] truncate">{importProgress.stage}</div>
          </div>
        )}

        {/* Media Type Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter media bin"
          className="grid grid-cols-4 gap-0.5 bg-[#141414] p-0.5 rounded-[3px] border border-[#2f2f2f]"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'video', label: 'Vid' },
              { id: 'picture', label: 'Pic' },
              { id: 'audio', label: 'Aud' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterKind === tab.id}
              data-testid={`media-bin-filter-${tab.id}`}
              onClick={() => setFilterKind(tab.id)}
              className={`py-0.5 text-[10px] font-medium rounded-[2px] transition-colors ${
                filterKind === tab.id
                  ? 'bg-[#2d8ceb] text-white'
                  : 'text-[#8e8e8e] hover:text-[#e4e4e4]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Asset List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {combinedList.length === 0 ? (
          <div
            data-testid="media-bin-empty"
            className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-3 py-6 rounded-[4px] border border-dashed border-[#343434] bg-[#171717]/70 space-y-2"
          >
            <Upload className="w-5 h-5 text-[#6f7a8d]" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-[#d4d4d4]">
                {totalUploadedCount === 0 ? 'Project Bin is empty' : `No ${filterKind} files`}
              </p>
              <p className="text-[10px] text-[#858585] leading-snug">
                Drop video, picture, or audio files here to start editing.
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerImport}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-[#2d8ceb] hover:bg-[#3a98f5] text-white text-[10.5px] font-medium transition-colors disabled:opacity-50"
            >
              <Upload className="w-3 h-3" aria-hidden="true" />
              <span>Import Media</span>
            </button>
          </div>
        ) : (
          combinedList.map((item) => {
          const kind: MediaBinKind = item.mediaKind ?? 'video';
          const modeLabel =
            item.ingestMode === 'proxy'
              ? 'H.264 Proxy'
              : item.ingestMode === 'desktop-zero-copy'
                ? 'Zero-Copy'
                : item.ingestMode === 'metadata-only'
                  ? 'Raw Master'
                  : null;

          return (
            <div
              key={item.id}
              data-testid={`media-bin-item-${item.id}`}
              draggable
              onDragStart={(e) => {
                const payload = serializeMediaBinDragPayload({
                  id: item.id,
                  name: item.name,
                  mediaKind: kind,
                  sourceKind: item.sourceKind,
                  fileIndex: item.fileIndex,
                  durationSec: item.durationSec,
                  previewUrl: item.previewUrl,
                  demoPictureStyle: item.demoPictureStyle,
                });
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData(MEDIA_BIN_DRAG_MIME, payload);
                e.dataTransfer.setData('text/plain', payload);
              }}
              title={`Drag "${item.name}" onto any timeline track (${
                kind === 'audio' ? 'A2, A3+' : kind === 'picture' ? 'P1+, V2+' : 'V1, V2+, V3+'
              })`}
              className="p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] hover:border-[#2d8ceb]/75 space-y-1.5 transition-colors cursor-grab active:cursor-grabbing"
            >
              <div className="flex items-start gap-1.5 min-w-0">
                <GripVertical
                  aria-hidden="true"
                  className="w-3 h-3 text-[#666666] mt-0.5 -ml-0.5 shrink-0"
                />
                {kind === 'picture' ? (
                  item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="w-7 h-5 object-cover rounded-[2px] border border-violet-400/40 shrink-0 mt-0.5"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-violet-400 mt-0.5 shrink-0" />
                  )
                ) : kind === 'audio' ? (
                  <Music2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <Film className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-[var(--studio-ink)] truncate">
                    {item.name}
                  </div>
                  <div className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate">
                    {item.durationSec.toFixed(1)}s
                    {item.width > 0 ? ` · ${item.width}×${item.height}` : ''} · {item.codecLabel}
                  </div>
                  {(item.sizeBytes || modeLabel) && (
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono text-[#8fa3c2] mt-0.5">
                      <span>{item.sizeBytes ? formatMediaFileSize(item.sizeBytes) : ''}</span>
                      {modeLabel && (
                        <span
                          className={
                            item.ingestMode === 'proxy' || item.ingestMode === 'desktop-zero-copy'
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }
                        >
                          {modeLabel}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {kind === 'video' && (
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => onAppendToV1(item)}
                    title="Append clip to Main Video Track V1"
                    className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)] text-[10px] font-medium text-[var(--studio-ink)] hover:text-white transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>Add V1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToV2Overlay(item)}
                    title="Add as B-Roll / Picture-in-Picture on Overlay Track"
                    className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-purple-950/50 hover:bg-purple-600 border border-purple-500/35 hover:border-purple-400 text-[10px] font-medium text-purple-200 hover:text-white transition-colors"
                  >
                    <Layers className="w-2.5 h-2.5" />
                    <span>Overlay</span>
                  </button>
                </div>
              )}

              {kind === 'picture' && (
                <button
                  type="button"
                  data-testid={`media-bin-add-pic-${item.id}`}
                  onClick={() => onAddPictureToTrack?.(item)}
                  className="w-full inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-violet-950/55 hover:bg-violet-600 border border-violet-500/40 hover:border-violet-400 text-[10px] font-medium text-violet-100 hover:text-white transition-colors"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>Add to Picture Track</span>
                </button>
              )}

              {kind === 'audio' && (
                <button
                  type="button"
                  data-testid={`media-bin-add-audio-${item.id}`}
                  onClick={() => onAddAudioToTrack?.(item)}
                  className="w-full inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-emerald-950/55 hover:bg-emerald-600 border border-emerald-500/40 hover:border-emerald-400 text-[10px] font-medium text-emerald-100 hover:text-white transition-colors"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>Add to Audio Track</span>
                </button>
              )}

              {kind === 'video' &&
                item.sourceKind === 'upload' &&
                item.ingestMode !== 'proxy' &&
                onBuildProxy && (
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => onBuildProxy(item)}
                    title="Optional: Build a lightweight GPU H.264 edit proxy (never runs automatically on import)"
                    className="w-full inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[2px] bg-[#1c2b3d] hover:bg-[#233852] border border-[#2d8ceb]/45 text-[9.5px] font-medium text-[#8fc7ff] disabled:opacity-45 transition-colors"
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>Optional: Build GPU Proxy</span>
                  </button>
                )}
            </div>
          );
          })
        )}
      </div>

      {/* Concise Workflow Footer */}
      <div className="px-2.5 py-1 border-t border-[#2f2f2f] bg-[#161616] text-[9.5px] text-[#858585] truncate shrink-0">
        Drag media onto any track · Drop 50GB+ Video, Picture, or Audio
      </div>
    </aside>
  );
}
